import { roundTo } from './internal.js';
import { scaleIngredientsForCookPortions } from './scaling.js';
import type {
  AggregatedShoppingItem,
  CompoundShoppingComponent,
  CompoundShoppingSource,
  IngredientUnit,
  NormalizedShoppingUnit,
  PantryStapleForShopping,
  PlannedShoppingSource,
  ShoppingAggregationSource,
  ShoppingItemSourceContribution,
  ShoppingQuantityLabels,
} from './types.js';
const VOLUME_SPOON_TO_ML: Partial<Record<IngredientUnit, number>> = {
  ml: 1,
  tbsp: 15,
  tsp: 5,
};

const DEFAULT_SHOPPING_QUANTITY_LABELS: Required<ShoppingQuantityLabels> = {
  g: 'g',
  ml: 'ml',
  pcs: 'pcs',
  tbsp: 'tbsp',
  tsp: 'tsp',
  pinch: 'pinch',
  kg: 'kg',
  l: 'l',
};

interface ShoppingContribution {
  productId?: string;
  name: string;
  aisle: string;
  quantity: number;
  unit: IngredientUnit;
  provenance: ShoppingItemSourceContribution;
}

function assertValidShoppingQuantity(quantity: number): void {
  if (!Number.isFinite(quantity) || quantity < 0) {
    throw new RangeError('Shopping quantity must be a non-negative finite number');
  }
}

/**
 * Converts compatible volume/spoon units into a single canonical `'ml'` unit
 * (`tbsp` = 15 ml, `tsp` = 5 ml) so Shopping List rows can merge them.
 * `'g'`, `'pcs'`, and `'pinch'` stay separate and pass through unchanged.
 */
export function normalizeCompatibleShoppingUnit(quantity: number, unit: IngredientUnit): NormalizedShoppingUnit {
  assertValidShoppingQuantity(quantity);
  const factor = VOLUME_SPOON_TO_ML[unit];
  if (factor === undefined) return { quantity, unit };
  return { quantity: quantity * factor, unit: 'ml' };
}

/**
 * Display-only formatting: `>= 1000 g` promotes to `kg` and `>= 1000 ml` to `l`
 * (1 decimal, `.0` trimmed), `g`/`ml` below that round to whole numbers, and all
 * other units show up to 1 decimal. Stored quantities keep their `IngredientUnit`.
 */
export function formatShoppingQuantity(
  quantity: number,
  unit: IngredientUnit,
  unitLabels?: ShoppingQuantityLabels
): string {
  assertValidShoppingQuantity(quantity);

  if (unit === 'g' || unit === 'ml') {
    if (quantity >= 1000) {
      const largerUnit = unit === 'g' ? 'kg' : 'l';
      const label = unitLabels?.[largerUnit] ?? DEFAULT_SHOPPING_QUANTITY_LABELS[largerUnit];
      return `${String(roundTo(quantity / 1000, 1))} ${label}`;
    }
    const label = unitLabels?.[unit] ?? DEFAULT_SHOPPING_QUANTITY_LABELS[unit];
    return `${Math.round(quantity)} ${label}`;
  }

  const label = unitLabels?.[unit] ?? DEFAULT_SHOPPING_QUANTITY_LABELS[unit];
  return `${String(roundTo(quantity, 1))} ${label}`;
}

function collectRecipeContributions(source: PlannedShoppingSource): ShoppingContribution[] {
  const scaled = scaleIngredientsForCookPortions(source.ingredients, source.baseServings, source.cookPortions);

  return scaled.map(ingredient => ({
    productId: ingredient.productId,
    name: ingredient.name,
    aisle: ingredient.aisle,
    quantity: ingredient.scaledQuantity,
    unit: ingredient.unit,
    provenance: {
      kind: 'recipe',
      label: source.label,
      quantity: ingredient.scaledQuantity,
      unit: ingredient.unit,
      planDate: source.planDate,
      mealPlanEntryId: source.mealPlanEntryId,
    },
  }));
}

export interface PantryStapleIdentity {
  productId?: string | null;
  name: string;
}

/** Matches two Pantry Staple identities by `productId` first, then trimmed lowercase name. */
export function stapleIdentitiesMatch(a: PantryStapleIdentity, b: PantryStapleIdentity): boolean {
  if (a.productId && a.productId === b.productId) return true;
  return a.name.trim().toLowerCase() === b.name.trim().toLowerCase();
}

function canExpandCompoundComponent(component: CompoundShoppingComponent, cookPortions: number): number | null {
  const gramsPerPortion = component.gramsPerPortion;
  const baseServings = component.baseServings;
  if (
    !component.recipeId ||
    !gramsPerPortion ||
    gramsPerPortion <= 0 ||
    !baseServings ||
    baseServings <= 0 ||
    component.eatGrams <= 0 ||
    cookPortions <= 0 ||
    !component.ingredients?.length
  ) {
    return null;
  }
  return (component.eatGrams / gramsPerPortion / baseServings) * cookPortions;
}

function collectCompoundContributions(source: CompoundShoppingSource): ShoppingContribution[] {
  return source.components.flatMap(component => {
    const scale = canExpandCompoundComponent(component, source.cookPortions);
    if (scale !== null && component.ingredients) {
      const scaled = scaleIngredientsForCookPortions(component.ingredients, 1, scale);
      return scaled.map(ingredient => ({
        productId: ingredient.productId,
        name: ingredient.name,
        aisle: ingredient.aisle,
        quantity: ingredient.scaledQuantity,
        unit: ingredient.unit,
        provenance: {
          kind: 'compound',
          label: component.label,
          quantity: ingredient.scaledQuantity,
          unit: ingredient.unit,
          planDate: source.planDate,
          mealPlanEntryId: source.mealPlanEntryId,
        },
      }));
    }

    const fallbackQuantity = roundTo(component.eatGrams * source.cookPortions, 2);
    return [
      {
        productId: component.productId,
        name: component.label,
        aisle: component.aisle ?? 'other',
        quantity: fallbackQuantity,
        unit: 'g',
        provenance: {
          kind: 'compound',
          label: component.label,
          quantity: fallbackQuantity,
          unit: 'g',
          planDate: source.planDate,
          mealPlanEntryId: source.mealPlanEntryId,
        },
      },
    ];
  });
}

/** Matches a Household Pantry Staple by `productId` first, then trimmed lowercase name. */
function matchesPantryStaple(
  contribution: ShoppingContribution,
  pantryStaples: readonly PantryStapleForShopping[] | undefined
): boolean {
  if (!pantryStaples) return false;
  return pantryStaples.some(staple => stapleIdentitiesMatch(staple, contribution));
}

function mergeContribution(
  map: Map<string, AggregatedShoppingItem>,
  memberId: string,
  contribution: ShoppingContribution
): void {
  const normalized = normalizeCompatibleShoppingUnit(contribution.quantity, contribution.unit);
  const identity = contribution.productId
    ? `product:${contribution.productId}`
    : `name:${contribution.name.trim().toLowerCase()}`;
  const key = `${identity}|${normalized.unit}`;

  const existing = map.get(key);
  if (existing) {
    existing.quantity = roundTo(existing.quantity + normalized.quantity, 2);
    if (!existing.memberIds.includes(memberId)) existing.memberIds.push(memberId);
    existing.sources.push(contribution.provenance);
    return;
  }

  map.set(key, {
    key,
    productId: contribution.productId,
    name: contribution.name.trim(),
    quantity: roundTo(normalized.quantity, 2),
    unit: normalized.unit,
    aisle: contribution.aisle,
    memberIds: [memberId],
    sources: [contribution.provenance],
  });
}

/**
 * Aggregates Shopping List ingredients across Household Meal Plan Entry sources,
 * expanding Compound Meal components, merging `tbsp`/`tsp`/`ml` into `'ml'`,
 * excluding Pantry Staple matches, and keeping per-source provenance. Entries
 * flagged `eatingOut` or `quick` contribute nothing.
 */
export function aggregateShoppingIngredients(
  sources: readonly ShoppingAggregationSource[],
  pantryStaples?: readonly PantryStapleForShopping[]
): AggregatedShoppingItem[] {
  const map = new Map<string, AggregatedShoppingItem>();

  for (const source of sources) {
    if (source.eatingOut || source.quick) continue;

    const contributions =
      'components' in source ? collectCompoundContributions(source) : collectRecipeContributions(source);

    for (const contribution of contributions) {
      if (matchesPantryStaple(contribution, pantryStaples)) continue;
      mergeContribution(map, source.memberId, contribution);
    }
  }

  return Array.from(map.values());
}
