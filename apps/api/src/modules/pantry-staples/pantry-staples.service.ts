import { PrismaService } from '@core/index';
import { normalizeCompatibleShoppingUnit } from '@kajet/nutrition-engine';
import type {
  AddPantryToShoppingListInput,
  CreatePantryStapleInput,
  PantryStaple,
  PantryStaplesQuery,
  UpdatePantryStapleInput,
} from '@kajet/shared-contracts';
import { Injectable, NotFoundException } from '@nestjs/common';

import { IngredientUnit, Prisma } from '../../generated/prisma/client';
import { requireActiveHouseholdId } from '../households';
import { parsePlanDate } from '../meal-plans/meal-plan.mapper';
import { CONTRACT_TO_INGREDIENT_UNIT, CONTRACT_TO_SUPERMARKET_AISLE } from '../products/product.mapper';
import {
  mapPantryStapleToResponse,
  PANTRY_STAPLE_NOT_FOUND_MESSAGE,
  PANTRY_STAPLE_SELECT,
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
      this.#prisma.shoppingListItem.findMany({
        where: { householdId, planWeekStart: parsePlanDate(query.anchorDate), checked: false },
        select: { pantryStapleId: true, quantity: true },
      }),
    ]);
    return staples.map(staple => mapPantryStapleToResponse(staple, this.#sumOpenQuantity(openItems, staple.id)));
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
   * anchor date (linked by `pantryStapleId`, then Product, then lowercase name, requiring
   * a compatible unit) instead of duplicating it, or inserts a manual row when none matches.
   * Always flags the staple low again.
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
        data: { quantity: match.quantity + staple.defaultQuantity, pantryStapleId: staple.id },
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

    const onListQuantity = await this.#sumOpenQuantityForStaple(householdId, anchorDate, staple.id);
    return mapPantryStapleToResponse({ ...staple, isLow: true }, onListQuantity);
  }

  /** Unchecked rows for one staple on the anchor date, summed; null when the staple is not on the list. */
  async #sumOpenQuantityForStaple(householdId: string, anchorDate: Date, stapleId: string): Promise<number | null> {
    const openItems = await this.#prisma.shoppingListItem.findMany({
      where: { householdId, planWeekStart: anchorDate, checked: false, pantryStapleId: stapleId },
      select: { quantity: true },
    });
    if (openItems.length === 0) return null;
    return openItems.reduce((sum, item) => sum + item.quantity, 0);
  }

  #sumOpenQuantity(
    openItems: readonly { pantryStapleId: string | null; quantity: number }[],
    stapleId: string
  ): number | null {
    const linked = openItems.filter(item => item.pantryStapleId === stapleId);
    if (linked.length === 0) return null;
    return linked.reduce((sum, item) => sum + item.quantity, 0);
  }

  /** Finds the unchecked row to increment: linked by FK, then Product, then lowercase name, with a compatible unit. */
  async #findIncrementTarget(
    householdId: string,
    anchorDate: Date,
    staple: PantryStapleRecord
  ): Promise<{ id: string; quantity: number; unit: IngredientUnit } | null> {
    const candidates = await this.#prisma.shoppingListItem.findMany({
      where: {
        householdId,
        planWeekStart: anchorDate,
        checked: false,
        OR: [
          { pantryStapleId: staple.id },
          ...(staple.productId !== null ? [{ productId: staple.productId }] : []),
          { name: { equals: staple.name, mode: Prisma.QueryMode.insensitive } },
        ],
      },
      orderBy: { createdAt: 'asc' },
      select: { id: true, quantity: true, unit: true },
    });
    const stapleUnit = normalizeCompatibleShoppingUnit(1, staple.defaultUnit).unit;
    return (
      candidates.find(
        candidate => normalizeCompatibleShoppingUnit(candidate.quantity, candidate.unit).unit === stapleUnit
      ) ?? null
    );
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
