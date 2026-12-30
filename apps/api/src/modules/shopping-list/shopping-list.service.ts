import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '@core/index';
import type { AggregatedShoppingItem } from '@kajet/nutrition-engine';
import {
  aggregateShoppingIngredients,
  normalizeCompatibleShoppingUnit,
  roundTo,
  stapleIdentitiesMatch,
} from '@kajet/nutrition-engine';
import type {
  CreateManualShoppingItemInput,
  ShoppingItemSource,
  ShoppingListItem,
  ShoppingListQuery,
  ShoppingListResponse,
  UpdateManualShoppingItemInput,
} from '@kajet/shared-contracts';
import { SupermarketAisleSchema } from '@kajet/shared-contracts';

import { Prisma } from '../../generated/prisma/client';
import { requireActiveHouseholdId } from '../households';
import { formatPlanDate, parsePlanDate } from '../meal-plans/meal-plan.mapper';
import { CONTRACT_TO_INGREDIENT_UNIT, CONTRACT_TO_SUPERMARKET_AISLE } from '../products/product.mapper';
import {
  AISLE_ORDER,
  INGREDIENT_UNIT_TO_CONTRACT,
  mapShoppingListItemToResponse,
  SHOPPING_ENTRY_SELECT,
  SHOPPING_LIST_ITEM_NOT_FOUND_MESSAGE,
  SHOPPING_LIST_ITEM_SELECT,
  type ShoppingListItemRecord,
  type ShoppingSourceEntryRecord,
} from './shopping-list.mapper';
import { ShoppingSourceBuilder } from './shopping-source-builder';

@Injectable()
export class ShoppingListService {
  readonly #prisma: PrismaService;
  readonly #sourceBuilder: ShoppingSourceBuilder;

  constructor(prisma: PrismaService) {
    this.#prisma = prisma;
    this.#sourceBuilder = new ShoppingSourceBuilder(prisma);
  }

  /**
   * Builds the rolling Shopping List for `anchorDate` across `dates`: aggregates the
   * Household Meal Plan Entries, syncs non-manual rows without resetting `checked`,
   * prunes stale unchecked rows, visually merges manual rows into matching auto items,
   * and sorts unchecked items first within each aisle.
   */
  async get(userId: string, query: ShoppingListQuery): Promise<ShoppingListResponse> {
    const householdId = await requireActiveHouseholdId(this.#prisma, userId);
    const memberIds = await this.#loadMemberIds(householdId);
    const entries = await this.#loadHouseholdEntries(householdId, memberIds, query.dates);
    const sources = await this.#sourceBuilder.build(memberIds, entries);
    const pantryStaples = await this.#prisma.pantryStaple.findMany({
      where: { householdId },
      select: { id: true, name: true, productId: true },
    });
    const aggregated = aggregateShoppingIngredients(sources, pantryStaples);
    const autoRows = await this.#syncAutoRows(householdId, query.anchorDate, aggregated);
    const manualRows = await this.#loadManualRows(householdId, query.anchorDate);
    const items = this.#buildItems(autoRows, manualRows, aggregated);

    return {
      anchorDate: query.anchorDate,
      dates: query.dates,
      plannedMealsCount: entries.length,
      dayMealCounts: this.#dayMealCounts(query.dates, entries),
      toBuyCount: items.filter(item => !item.checked).length,
      items,
    };
  }

  async createManual(userId: string, input: CreateManualShoppingItemInput): Promise<ShoppingListItem> {
    const householdId = await requireActiveHouseholdId(this.#prisma, userId);
    const created = await this.#prisma.shoppingListItem.create({
      data: {
        householdId,
        name: input.name,
        quantity: input.quantity,
        unit: CONTRACT_TO_INGREDIENT_UNIT[input.unit],
        aisle: CONTRACT_TO_SUPERMARKET_AISLE[input.aisle],
        isManual: true,
        planWeekStart: parsePlanDate(input.anchorDate),
        memberIds: [],
      },
      select: SHOPPING_LIST_ITEM_SELECT,
    });
    return mapShoppingListItemToResponse(created);
  }

  /**
   * Toggles `checked` on any Household item and applies manual-field edits (manual rows
   * only). Checking a Pantry Staple-linked item records `lastBoughtAt` and clears `isLow`;
   * unchecking flags `isLow` again and leaves `lastBoughtAt` untouched.
   */
  async update(userId: string, itemId: string, input: UpdateManualShoppingItemInput): Promise<ShoppingListItem> {
    const householdId = await requireActiveHouseholdId(this.#prisma, userId);
    const row = await this.#prisma.shoppingListItem.findFirst({
      where: { id: itemId, householdId },
      select: SHOPPING_LIST_ITEM_SELECT,
    });
    if (!row) throw new NotFoundException(SHOPPING_LIST_ITEM_NOT_FOUND_MESSAGE);

    const data: Prisma.ShoppingListItemUpdateInput = {};
    if (input.checked !== undefined) data.checked = input.checked;
    this.#applyManualEdits(row, input, data);

    const updated =
      Object.keys(data).length > 0
        ? await this.#prisma.shoppingListItem.update({
            where: { id: itemId },
            data,
            select: SHOPPING_LIST_ITEM_SELECT,
          })
        : row;

    if (input.checked !== undefined) await this.#applyStapleCheckTransition(householdId, row, input.checked);

    return mapShoppingListItemToResponse(updated);
  }

  /** Deletes a manual item; auto-aggregated rows are 400 rejections (they re-sync from the planner). */
  async remove(userId: string, itemId: string): Promise<void> {
    const householdId = await requireActiveHouseholdId(this.#prisma, userId);
    const row = await this.#prisma.shoppingListItem.findFirst({
      where: { id: itemId, householdId },
      select: { id: true, isManual: true },
    });
    if (!row) throw new NotFoundException(SHOPPING_LIST_ITEM_NOT_FOUND_MESSAGE);
    if (!row.isManual) throw new BadRequestException('Only manual Shopping List items can be deleted');

    await this.#prisma.shoppingListItem.delete({ where: { id: itemId } });
  }

  async #loadMemberIds(householdId: string): Promise<string[]> {
    const memberships = await this.#prisma.householdMember.findMany({
      where: { householdId },
      select: { userId: true },
    });
    return memberships.map(membership => membership.userId);
  }

  /** Household entries across `dates`, including legacy rows with a null household owned by a Household Member. */
  #loadHouseholdEntries(
    householdId: string,
    memberIds: readonly string[],
    dates: readonly string[]
  ): Promise<ShoppingSourceEntryRecord[]> {
    return this.#prisma.mealPlanEntry.findMany({
      where: {
        planDate: { in: dates.map(date => parsePlanDate(date)) },
        OR: [{ householdId }, { householdId: null, userId: { in: [...memberIds] } }],
      },
      orderBy: [{ planDate: 'asc' }, { slot: 'asc' }],
      select: SHOPPING_ENTRY_SELECT,
    });
  }

  /**
   * Syncs non-manual rows for the anchor date against the aggregation. The partial unique
   * index on `(household_id, plan_week_start, aggregation_key)` cannot serve as an upsert
   * conflict target, so existing rows are matched in memory before update/create. Updates
   * never touch `checked`, checked rows are never pruned, and stale unchecked rows are
   * deleted so a deselected day's leftovers disappear.
   */
  async #syncAutoRows(
    householdId: string,
    anchorDate: string,
    aggregated: readonly AggregatedShoppingItem[]
  ): Promise<ShoppingListItemRecord[]> {
    const anchor = parsePlanDate(anchorDate);
    const existing = await this.#prisma.shoppingListItem.findMany({
      where: { householdId, planWeekStart: anchor, isManual: false },
      select: SHOPPING_LIST_ITEM_SELECT,
    });
    const rowByKey = new Map<string, ShoppingListItemRecord>();
    for (const row of existing) {
      if (row.aggregationKey !== null) rowByKey.set(row.aggregationKey, row);
    }

    const { toUpdate, toCreate } = this.#partitionSyncRows(householdId, anchor, aggregated, rowByKey);

    if (toUpdate.length > 0) {
      await Promise.all(toUpdate.map(({ id, data }) => this.#prisma.shoppingListItem.update({ where: { id }, data })));
    }
    if (toCreate.length > 0) {
      await this.#prisma.shoppingListItem.createMany({ data: toCreate });
    }

    await this.#prisma.shoppingListItem.deleteMany({
      where: {
        householdId,
        planWeekStart: anchor,
        isManual: false,
        checked: false,
        aggregationKey: { notIn: aggregated.map(item => item.key) },
      },
    });

    return this.#loadRows(householdId, anchor, false);
  }

  #partitionSyncRows(
    householdId: string,
    anchor: Date,
    aggregated: readonly AggregatedShoppingItem[],
    rowByKey: ReadonlyMap<string, ShoppingListItemRecord>
  ): {
    toUpdate: { id: string; data: Prisma.ShoppingListItemUpdateInput }[];
    toCreate: Prisma.ShoppingListItemCreateManyInput[];
  } {
    const toUpdate: { id: string; data: Prisma.ShoppingListItemUpdateInput }[] = [];
    const toCreate: Prisma.ShoppingListItemCreateManyInput[] = [];

    for (const item of aggregated) {
      const data = {
        name: item.name,
        quantity: item.quantity,
        unit: CONTRACT_TO_INGREDIENT_UNIT[item.unit],
        aisle: CONTRACT_TO_SUPERMARKET_AISLE[SupermarketAisleSchema.parse(item.aisle)],
        memberIds: item.memberIds,
        productId: item.productId ?? null,
      };
      const row = rowByKey.get(item.key);
      if (row) {
        toUpdate.push({ id: row.id, data });
      } else {
        toCreate.push({ householdId, planWeekStart: anchor, isManual: false, aggregationKey: item.key, ...data });
      }
    }

    return { toUpdate, toCreate };
  }

  #loadRows(householdId: string, anchor: Date, isManual: boolean): Promise<ShoppingListItemRecord[]> {
    return this.#prisma.shoppingListItem.findMany({
      where: { householdId, planWeekStart: anchor, isManual },
      select: SHOPPING_LIST_ITEM_SELECT,
    });
  }

  #loadManualRows(householdId: string, anchorDate: string): Promise<ShoppingListItemRecord[]> {
    return this.#loadRows(householdId, parsePlanDate(anchorDate), true);
  }

  /** Maps auto rows to response items, folding unchecked manual rows into matching unchecked auto items. */
  #buildItems(
    autoRows: readonly ShoppingListItemRecord[],
    manualRows: readonly ShoppingListItemRecord[],
    aggregated: readonly AggregatedShoppingItem[]
  ): ShoppingListItem[] {
    const aggregatedByKey = new Map(aggregated.map(item => [item.key, item]));
    const items: ShoppingListItem[] = [];
    const mergedManualIds = new Set<string>();

    for (const row of autoRows) {
      const aggregatedItem = row.aggregationKey !== null ? aggregatedByKey.get(row.aggregationKey) : undefined;
      if (!row.checked && aggregatedItem) {
        items.push(this.#mergeManualIntoAutoItem(row, aggregatedItem, manualRows, mergedManualIds));
      } else {
        items.push({ ...mapShoppingListItemToResponse(row), sources: aggregatedItem?.sources ?? [] });
      }
    }
    for (const row of manualRows) {
      if (!mergedManualIds.has(row.id)) items.push(mapShoppingListItemToResponse(row));
    }

    return this.#sortItems(items);
  }

  #mergeManualIntoAutoItem(
    row: ShoppingListItemRecord,
    aggregatedItem: AggregatedShoppingItem,
    manualRows: readonly ShoppingListItemRecord[],
    mergedManualIds: Set<string>
  ): ShoppingListItem {
    let quantity = aggregatedItem.quantity;
    const sources: ShoppingItemSource[] = [...aggregatedItem.sources];

    for (const manual of manualRows) {
      if (mergedManualIds.has(manual.id) || manual.checked) continue;
      if (!this.#manualMatchesAutoItem(manual, aggregatedItem)) continue;
      mergedManualIds.add(manual.id);
      quantity += normalizeCompatibleShoppingUnit(manual.quantity, manual.unit).quantity;
      sources.push({
        kind: manual.pantryStapleId ? 'pantry' : 'manual',
        label: manual.name,
        quantity: manual.quantity,
        unit: INGREDIENT_UNIT_TO_CONTRACT[manual.unit],
        shoppingListItemId: manual.id,
      });
    }

    return { ...mapShoppingListItemToResponse(row), quantity: roundTo(quantity, 2), sources };
  }

  #manualMatchesAutoItem(manual: ShoppingListItemRecord, item: AggregatedShoppingItem): boolean {
    const unit = normalizeCompatibleShoppingUnit(manual.quantity, manual.unit).unit;
    return stapleIdentitiesMatch(manual, item) && unit === item.unit;
  }

  #sortItems(items: readonly ShoppingListItem[]): ShoppingListItem[] {
    return [...items].sort(
      (a, b) =>
        (AISLE_ORDER.get(CONTRACT_TO_SUPERMARKET_AISLE[a.aisle]) ?? 0) -
          (AISLE_ORDER.get(CONTRACT_TO_SUPERMARKET_AISLE[b.aisle]) ?? 0) ||
        Number(a.checked) - Number(b.checked) ||
        a.name.localeCompare(b.name)
    );
  }

  #dayMealCounts(dates: readonly string[], entries: readonly ShoppingSourceEntryRecord[]): Record<string, number> {
    const counts = new Map<string, number>(dates.map(date => [date, 0]));
    for (const entry of entries) {
      const key = formatPlanDate(entry.planDate);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Object.fromEntries(counts);
  }

  #applyManualEdits(
    row: ShoppingListItemRecord,
    input: UpdateManualShoppingItemInput,
    data: Prisma.ShoppingListItemUpdateInput
  ): void {
    const hasManualEdits =
      input.name !== undefined || input.quantity !== undefined || input.unit !== undefined || input.aisle !== undefined;
    if (!hasManualEdits) return;
    if (!row.isManual) throw new BadRequestException('Only manual Shopping List items can be edited');

    if (input.name !== undefined) data.name = input.name;
    if (input.quantity !== undefined) data.quantity = input.quantity;
    if (input.unit !== undefined) data.unit = CONTRACT_TO_INGREDIENT_UNIT[input.unit];
    if (input.aisle !== undefined) data.aisle = CONTRACT_TO_SUPERMARKET_AISLE[input.aisle];
  }

  /** Check/uncheck transitions for the Pantry Staple linked to the item, matched by FK first, then product/name. */
  async #applyStapleCheckTransition(householdId: string, row: ShoppingListItemRecord, checked: boolean): Promise<void> {
    const staple = await this.#findLinkedStaple(householdId, row);
    if (!staple) return;
    await this.#prisma.pantryStaple.update({
      where: { id: staple.id },
      data: checked ? { lastBoughtAt: new Date(), isLow: false } : { isLow: true },
    });
  }

  async #findLinkedStaple(householdId: string, row: ShoppingListItemRecord): Promise<{ id: string } | null> {
    if (row.pantryStapleId) {
      return this.#prisma.pantryStaple.findFirst({
        where: { id: row.pantryStapleId, householdId },
        select: { id: true },
      });
    }
    const staples = await this.#prisma.pantryStaple.findMany({
      where: { householdId },
      select: { id: true, name: true, productId: true },
    });
    const byProduct = staples.find(staple => row.productId !== null && staple.productId === row.productId);
    return byProduct ?? staples.find(staple => stapleIdentitiesMatch(staple, row)) ?? null;
  }
}
