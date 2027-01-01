import { type APIResponse, type Page } from '@playwright/test';

import {
  type CreateMealPlanEntryInput,
  type CreateRecipeInput,
  type IngredientUnit,
  type MealPlanEntryResponse,
  type MealSlot,
  type RecipeResponse,
  type SupermarketAisle,
} from '@kajet/shared-contracts';

import { createMealPlanEntry, createPlannerRecipe } from './meal-plan.api';

/**
 * API-side seeding for the Shopping List specs: recipes (including `isStaple` ingredients that
 * seed Household Pantry Staples on write) and Meal Plan Entries are prepared through the real
 * HTTP seam with the signed-in browser session cookie, so specs start from a known planner
 * state without driving every setup click through the UI.
 */

async function expectOk(response: APIResponse, what: string): Promise<void> {
  if (!response.ok()) {
    const body = await response.text();
    throw new Error(`Failed to ${what} (${response.status()}): ${body}`);
  }
}

/** One Shopping List recipe ingredient seed; `isStaple` ingredients also seed a Pantry Staple. */
export interface ShoppingIngredientSeed {
  name: string;
  quantity: number;
  unit: IngredientUnit;
  aisle: SupermarketAisle;
  isStaple?: boolean;
}

/** A one-step original recipe with the given custom ingredients at `baseServings` portions. */
export function shoppingRecipePayload(
  title: string,
  ingredients: readonly ShoppingIngredientSeed[],
  options: { baseServings?: number } = {}
): CreateRecipeInput {
  const { baseServings = 2 } = options;
  return {
    title,
    sourceType: 'original',
    isPublic: false,
    defaultSlots: ['lunch_dinner'],
    activeTimeMinutes: 5,
    totalTimeMinutes: 15,
    baseServings,
    tags: [],
    equipment: [],
    unitConversions: {},
    ingredients: ingredients.map((seed, index) => ({
      id: `ing-${index + 1}`,
      customName: seed.name,
      quantity: seed.quantity,
      unit: seed.unit,
      aisle: seed.aisle,
      optional: false,
      isStaple: seed.isStaple ?? false,
    })),
    steps: [
      {
        id: 'step-1',
        order: 0,
        label: 'Combine',
        stepText: 'Combine the ingredients.',
        isBackground: false,
        ingredientIds: ingredients.map((_seed, index) => `ing-${index + 1}`),
      },
    ],
  };
}

export async function createShoppingRecipe(
  page: Page,
  title: string,
  ingredients: readonly ShoppingIngredientSeed[]
): Promise<RecipeResponse> {
  return createPlannerRecipe(page, shoppingRecipePayload(title, ingredients));
}

/**
 * Plans `recipe` on `planDate` with `cookPortions` cook portions; pass `eatingOut: true` for an
 * Eating Out entry that contributes nothing to the Shopping List.
 */
export async function planRecipeOnDate(
  page: Page,
  recipe: RecipeResponse,
  planDate: string,
  options: { slot?: MealSlot; cookPortions?: number; eatingOut?: boolean } = {}
): Promise<MealPlanEntryResponse> {
  const { slot = 'lunch_dinner', cookPortions = 2, eatingOut = false } = options;
  const input: CreateMealPlanEntryInput = {
    planDate,
    slot,
    recipeId: recipe.id,
    cookPortions,
    eatPortions: 1,
    eatUnit: 'portion',
    eatingOut,
    saveQuickAsProduct: false,
  };
  return createMealPlanEntry(page, input);
}

/** An ad-hoc Compound Meal component; without a linked recipe it contributes the grams fallback. */
export interface CompoundComponentSeed {
  label: string;
  eatGrams: number;
  aisle: SupermarketAisle;
}

/**
 * Plans a Compound Meal on `planDate`. Components without a linked recipe contribute the grams
 * fallback: one `g` row per component at `eatGrams * cookPortions` under the component aisle.
 */
export async function planCompoundMealOnDate(
  page: Page,
  planDate: string,
  components: readonly CompoundComponentSeed[],
  options: { slot?: MealSlot; cookPortions?: number; label?: string } = {}
): Promise<MealPlanEntryResponse> {
  const { slot = 'lunch_dinner', cookPortions = 2, label } = options;
  const input: CreateMealPlanEntryInput = {
    planDate,
    slot,
    customLabel: label,
    cookPortions,
    eatPortions: 1,
    eatUnit: 'portion',
    eatingOut: false,
    saveQuickAsProduct: false,
    components: components.map((component, index) => ({
      id: `comp-${index + 1}`,
      label: component.label,
      eatGrams: component.eatGrams,
      stepGrams: 25,
      aisle: component.aisle,
      macrosPer100g: { kcal: 250, proteinG: 8, carbsG: 12, fatG: 18 },
    })),
  };
  return createMealPlanEntry(page, input);
}
