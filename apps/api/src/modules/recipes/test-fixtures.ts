import { EquipmentType, MealSlot, RecipeOriginType } from '../../generated/prisma/client';
import type { RecipeRecord } from './recipe.mapper';

export const OWNER_ID = '550e8400-e29b-41d4-a716-446655440001';
export const RECIPE_ID = '550e8400-e29b-41d4-a716-446655440010';
export const FIXTURE_NOW = new Date('2026-12-06T12:00:00.000Z');

export type RecipeFixtureKind = 'original' | 'imported';

const SHARED_FIELDS = {
  id: RECIPE_ID,
  ownerUserId: OWNER_ID,
  householdId: null,
  isPublic: false,
  baseServings: 2,
  perPortionMacrosOverride: null,
};

type RecipeKindDefaults = Omit<
  RecipeRecord,
  | 'id'
  | 'ownerUserId'
  | 'householdId'
  | 'isPublic'
  | 'baseServings'
  | 'perPortionMacrosOverride'
  | 'createdAt'
  | 'updatedAt'
>;

const KIND_DEFAULTS: Record<RecipeFixtureKind, RecipeKindDefaults> = {
  original: {
    title: 'Overnight Oats',
    sourceType: RecipeOriginType.original,
    sourceUrl: null,
    sourceAuthor: 'Grandma',
    sourceAuthorUrl: null,
    defaultSlots: [MealSlot.breakfast],
    imageUrl: null,
    tags: ['#quick', '#family'],
    activeTimeMinutes: 5,
    totalTimeMinutes: 10,
    equipment: [EquipmentType.bowl],
    note: 'Add berries right before serving.',
    unitConversions: { gramsPerPortion: 250 },
    ingredients: [
      {
        id: 'ing-1',
        customName: 'Rolled oats',
        quantity: 100,
        unit: 'g',
        aisle: 'dry_goods',
        optional: false,
        isStaple: false,
        macrosPer100: { kcal: 380, proteinG: 13, carbsG: 66, fatG: 7 },
      },
      {
        id: 'ing-2',
        customName: 'Milk',
        quantity: 200,
        unit: 'ml',
        aisle: 'dairy',
        optional: false,
        isStaple: false,
        macrosPer100: { kcal: 50, proteinG: 3.3, carbsG: 4.8, fatG: 2 },
      },
    ],
    steps: [
      {
        id: 'step-1',
        order: 0,
        label: 'Mix base',
        stepText: 'Stir oats and milk in a bowl.',
        isBackground: false,
        ingredientIds: ['ing-1', 'ing-2'],
      },
    ],
    cachedPerPortionMacros: { kcal: 240, proteinG: 9.8, carbsG: 37.8, fatG: 5.5 },
  },
  imported: {
    title: 'Żurek Śląski z Kiełbasą',
    sourceType: RecipeOriginType.imported,
    sourceUrl: 'https://kuchnia.example.com/zurek-slaski',
    sourceAuthor: 'Zofia Kowalska',
    sourceAuthorUrl: 'https://kuchnia.example.com/zofia',
    defaultSlots: [MealSlot.lunch_dinner],
    imageUrl: 'https://images.example.com/zurek.png',
    tags: ['#obiad', '#tradycyjne'],
    activeTimeMinutes: 20,
    totalTimeMinutes: 55,
    equipment: [EquipmentType.pot, EquipmentType.knife_board],
    note: 'Podawać z jajkiem ugotowanym na twardo i świeżym chlebem.',
    unitConversions: {
      yieldLabel: '2 miski',
      gramsPerPortion: 350,
      piecesPerPortion: 1,
    },
    ingredients: [
      {
        id: 'ing-1',
        customName: 'Zakwas żytni',
        quantity: 400,
        unit: 'ml',
        aisle: 'beverages',
        optional: false,
        isStaple: false,
        macrosPer100: { kcal: 45, proteinG: 1.2, carbsG: 9.5, fatG: 0.2 },
      },
      {
        id: 'ing-2',
        customName: 'Majeranek suszony',
        quantity: 1,
        unit: 'tbsp',
        aisle: 'spices',
        optional: false,
        isStaple: true,
        notes: 'Rozetrzeć w dłoniach',
      },
    ],
    steps: [
      {
        id: 'step-2',
        order: 1,
        label: 'Dodaj zakwas',
        stepText: 'Wlej zakwas i gotuj na małym ogniu przez 10 minut.',
        timerSeconds: 600,
        isBackground: true,
        dependsOnStepId: 'step-1',
        ingredientIds: ['ing-1', 'ing-2'],
      },
      {
        id: 'step-1',
        order: 0,
        label: 'Wywar',
        stepText: 'Zagotuj wywar z białą kiełbasą i liściem laurowym.',
        isBackground: false,
        ingredientIds: [],
      },
    ],
    cachedPerPortionMacros: { kcal: 420, proteinG: 21.5, carbsG: 28, fatG: 24 },
  },
};

/**
 * Builds a Prisma-shaped recipe record for service unit tests.
 * `kind` selects the shared defaults (an original home recipe vs. an imported
 * recipe with full attribution); `overrides` spreads last so tests can tweak
 * any field. Nested defaults are cloned per call so records stay independent.
 */
export function makeRecipeRecord(kind: RecipeFixtureKind, overrides?: Partial<RecipeRecord>): RecipeRecord {
  return {
    ...structuredClone(SHARED_FIELDS),
    ...structuredClone(KIND_DEFAULTS[kind]),
    createdAt: FIXTURE_NOW,
    updatedAt: FIXTURE_NOW,
    ...overrides,
  };
}
