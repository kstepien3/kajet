import { Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '@core/index';
import { normalizeCompatibleShoppingUnit, roundTo, stapleIdentitiesMatch } from '@kajet/nutrition-engine';
import type {
  AddPantryToShoppingListInput,
  CreatePantryStapleInput,
  PantryStaple,
  PantryStaplesQuery,
  UpdatePantryStapleInput,
} from '@kajet/shared-contracts';

import { requireActiveHouseholdId } from '../households';
import { parsePlanDate } from '../meal-plans/meal-plan.mapper';
import { CONTRACT_TO_INGREDIENT_UNIT, CONTRACT_TO_SUPERMARKET_AISLE } from '../products/product.mapper';
import { INGREDIENT_UNIT_TO_CONTRACT } from '../shopping-list/shopping-list.mapper';
import {
  mapPantryStapleToResponse,
  OPEN_ITEM_SELECT,
  type OpenItemRecord,
  PANTRY_STAPLE_NOT_FOUND_MESSAGE,
  PANTRY_STAPLE_SELECT,
  type PantryOnListSummary,
  type PantryStapleRecord,
} from './pantry-staples.mapper';

@Injectable()
export class PantryStaplesService {
  readonly #prisma: PrismaService;

  constructor(prisma: PrismaService) {
    this.#prisma = prisma;
  }

  /** Lists the active Household's Pantry Staples with their on-list state for `anchorDate`. */
  async list(userId: string, query: PantryStaplesQuery): Promise<PantryStaple[]> {
    const householdId = await requireActiveHouseholdId(this.#prisma, userId);
    const [staples, openItems] = await Promise.all([
      this.#prisma.pantryStaple.findMany({
        where: { householdId },
        orderBy: { name: 'asc' },
        select: PANTRY_STAPLE_SELECT,
      }),
      this.#loadOpenItems(householdId, parsePlanDate(query.anchorDate)),
    ]);
    return staples.map(staple => mapPantryStapleToResponse(staple, this.#sumOpenQuantity(openItems, staple)));
  }

  async create(userId: string, input: CreatePantryStapleInput): Promise<PantryStaple> {
    const householdId = await requireActiveHouseholdId(this.#prisma, userId);
    if (input.productId) await this.#assertProductAvailable(userId, input.productId);

    const created = await this.#prisma.pantryStaple.create({
      data: {
        householdId,
        name: input.name,
        productId: input.productId ?? null,
        aisle: CONTRACT_TO_SUPERMARKET_AISLE[input.aisle],
        defaultQuantity: input.defaultQuantity,
        defaultUnit: CONTRACT_TO_INGREDIENT_UNIT[input.defaultUnit],
      },
      select: PANTRY_STAPLE_SELECT,
    });
    return mapPantryStapleToResponse(created, null);
  }

  async update(userId: string, stapleId: string, input: UpdatePantryStapleInput): Promise<PantryStaple> {
    const householdId = await requireActiveHouseholdId(this.#prisma, userId);
    const existing = await this.#prisma.pantryStaple.findFirst({
      where: { id: stapleId, householdId },
      select: PANTRY_STAPLE_SELECT,
    });
    if (!existing) throw new NotFoundException(PANTRY_STAPLE_NOT_FOUND_MESSAGE);
    if (input.productId) await this.#assertProductAvailable(userId, input.productId);

    const updated = await this.#prisma.pantryStaple.update({
      where: { id: stapleId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.productId !== undefined ? { productId: input.productId } : {}),
        ...(input.aisle !== undefined ? { aisle: CONTRACT_TO_SUPERMARKET_AISLE[input.aisle] } : {}),
        ...(input.defaultQuantity !== undefined ? { defaultQuantity: input.defaultQuantity } : {}),
        ...(input.defaultUnit !== undefined ? { defaultUnit: CONTRACT_TO_INGREDIENT_UNIT[input.defaultUnit] } : {}),
      },
      select: PANTRY_STAPLE_SELECT,
    });
    return mapPantryStapleToResponse(updated, null);
  }

  async remove(userId: string, stapleId: string): Promise<void> {
    const householdId = await requireActiveHouseholdId(this.#prisma, userId);
    const deleted = await this.#prisma.pantryStaple.deleteMany({ where: { id: stapleId, householdId } });
    if (deleted.count === 0) throw new NotFoundException(PANTRY_STAPLE_NOT_FOUND_MESSAGE);
  }

  /**
   * One-tap re-add: increments the staple's existing unchecked Shopping List row for the
   * anchor date (linked by `pantryStapleId`, then Product, then trimmed lowercase name,
   * requiring a compatible unit) instead of duplicating it, or inserts a manual row when
   * none matches. Always flags the staple low again.
   */
  async addToList(userId: string, stapleId: string, input: AddPantryToShoppingListInput): Promise<PantryStaple> {
    const householdId = await requireActiveHouseholdId(this.#prisma, userId);
    const staple = await this.#prisma.pantryStaple.findFirst({
      where: { id: stapleId, householdId },
      select: PANTRY_STAPLE_SELECT,
    });
    if (!staple) throw new NotFoundException(PANTRY_STAPLE_NOT_FOUND_MESSAGE);

    const anchorDate = parsePlanDate(input.anchorDate);
    const match = await this.#findIncrementTarget(householdId, anchorDate, staple);
    if (match) {
      await this.#prisma.shoppingListItem.update({
        where: { id: match.id },
        data: { ...this.#nextIncrementPayload(match, staple), pantryStapleId: staple.id },
      });
    } else {
      await this.#prisma.shoppingListItem.create({
        data: {
          householdId,
          name: staple.name,
          quantity: staple.defaultQuantity,
          unit: staple.defaultUnit,
          aisle: staple.aisle,
          isManual: true,
          pantryStapleId: staple.id,
          planWeekStart: anchorDate,
          memberIds: [],
        },
      });
    }

    await this.#prisma.pantryStaple.update({ where: { id: staple.id }, data: { isLow: true } });

    const openItems = await this.#loadOpenItems(householdId, anchorDate);
    return mapPantryStapleToResponse({ ...staple, isLow: true }, this.#sumOpenQuantity(openItems, staple));
  }

  /** Unchecked Shopping List rows on the anchor date, oldest first; the rows staple matching considers. */
  #loadOpenItems(householdId: string, anchorDate: Date): Promise<OpenItemRecord[]> {
    return this.#prisma.shoppingListItem.findMany({
      where: { householdId, planWeekStart: anchorDate, checked: false },
      orderBy: { createdAt: 'asc' },
      select: OPEN_ITEM_SELECT,
    });
  }

  /**
   * Sums the unchecked anchor-date rows that denote the staple, using the same matching the
   * re-add uses to pick its increment target. Normalizes mixed compatible volume/spoon units
   * to `ml` before summing; returns the summed unit so badges never format with a mismatched
   * `defaultUnit`. Null when the staple is not on the list.
   */
  #sumOpenQuantity(openItems: readonly OpenItemRecord[], staple: PantryStapleRecord): PantryOnListSummary | null {
    const matching = openItems.filter(item => this.#denotesStaple(item, staple));
    if (matching.length === 0) return null;
    const uniformUnit = matching.every(item => item.unit === matching[0].unit);
    if (uniformUnit) {
      return {
        quantity: roundTo(
          matching.reduce((sum, item) => sum + item.quantity, 0),
          2
        ),
        unit: INGREDIENT_UNIT_TO_CONTRACT[matching[0].unit],
      };
    }
    const normalized = matching.map(item => normalizeCompatibleShoppingUnit(item.quantity, item.unit));
    return {
      quantity: roundTo(
        normalized.reduce((sum, item) => sum + item.quantity, 0),
        2
      ),
      unit: normalized[0].unit,
    };
  }

  #nextIncrementPayload(
    match: OpenItemRecord,
    staple: PantryStapleRecord
  ): { quantity: number; unit?: OpenItemRecord['unit'] } {
    if (match.unit === staple.defaultUnit) {
      return { quantity: roundTo(match.quantity + staple.defaultQuantity, 2) };
    }
    const existing = normalizeCompatibleShoppingUnit(match.quantity, match.unit);
    const added = normalizeCompatibleShoppingUnit(staple.defaultQuantity, staple.defaultUnit);
    return {
      quantity: roundTo(existing.quantity + added.quantity, 2),
      unit: CONTRACT_TO_INGREDIENT_UNIT[existing.unit],
    };
  }

  /** Finds the row to increment: the staple's oldest unchecked row denoting it with a compatible unit. */
  async #findIncrementTarget(
    householdId: string,
    anchorDate: Date,
    staple: PantryStapleRecord
  ): Promise<OpenItemRecord | null> {
    const candidates = await this.#loadOpenItems(householdId, anchorDate);
    return candidates.find(candidate => this.#denotesStaple(candidate, staple)) ?? null;
  }

  /** The shared on-list rule: the row carries the staple's FK or matches its Product/name identity, with a compatible unit. */
  #denotesStaple(item: OpenItemRecord, staple: PantryStapleRecord): boolean {
    const compatibleUnit =
      normalizeCompatibleShoppingUnit(item.quantity, item.unit).unit ===
      normalizeCompatibleShoppingUnit(1, staple.defaultUnit).unit;
    return compatibleUnit && (item.pantryStapleId === staple.id || stapleIdentitiesMatch(staple, item));
  }

  /** Staples may reference the caller's own Products or the shared catalog; foreign personal Products 404. */
  async #assertProductAvailable(userId: string, productId: string): Promise<void> {
    const product = await this.#prisma.product.findFirst({
      where: { id: productId, OR: [{ ownerUserId: userId }, { ownerUserId: null }] },
      select: { id: true },
    });
    if (!product) throw new NotFoundException('Product not found');
  }
}
