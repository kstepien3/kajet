import { marker } from '@jsverse/transloco-keys-manager/marker';

import {
  type EquipmentType,
  EquipmentTypeSchema,
  type IngredientUnit,
  IngredientUnitSchema,
  type SupermarketAisle,
  SupermarketAisleSchema,
} from '@kajet/shared-contracts';

export const EQUIPMENT_TYPES: readonly EquipmentType[] = EquipmentTypeSchema.options;
export const INGREDIENT_UNITS: readonly IngredientUnit[] = IngredientUnitSchema.options;
export const SUPERMARKET_AISLES: readonly SupermarketAisle[] = SupermarketAisleSchema.options;

export const AISLE_LABEL_KEYS: Record<SupermarketAisle, string> = {
  produce: marker('AISLE.PRODUCE'),
  dairy: marker('AISLE.DAIRY'),
  meat_fish: marker('AISLE.MEAT_FISH'),
  bakery: marker('AISLE.BAKERY'),
  dry_goods: marker('AISLE.DRY_GOODS'),
  frozen: marker('AISLE.FROZEN'),
  spices: marker('AISLE.SPICES'),
  beverages: marker('AISLE.BEVERAGES'),
  household: marker('AISLE.HOUSEHOLD'),
  other: marker('AISLE.OTHER'),
};

export const UNIT_LABEL_KEYS: Record<IngredientUnit, string> = {
  g: marker('INGREDIENT_UNIT.G'),
  ml: marker('INGREDIENT_UNIT.ML'),
  pcs: marker('INGREDIENT_UNIT.PCS'),
  tbsp: marker('INGREDIENT_UNIT.TBSP'),
  tsp: marker('INGREDIENT_UNIT.TSP'),
  pinch: marker('INGREDIENT_UNIT.PINCH'),
};

export function normalizeRecipeTag(raw: string): string {
  const cleaned = raw.trim().replace(/,+$/, '').replace(/^#+/, '').trim();
  if (!cleaned) return '';
  return `#${cleaned}`.slice(0, 40);
}

export const SUGGESTED_TAG_KEYS: readonly string[] = [
  marker('SUGGESTED_TAGS.QUICK'),
  marker('SUGGESTED_TAGS.VEGETARIAN'),
  marker('SUGGESTED_TAGS.FAMILY'),
  marker('SUGGESTED_TAGS.BREAKFAST'),
  marker('SUGGESTED_TAGS.DESSERT'),
  marker('SUGGESTED_TAGS.MEAL_PREP'),
];
