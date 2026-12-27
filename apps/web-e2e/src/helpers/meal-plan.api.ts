import {
  type CreateMealPlanEntryInput,
  type CreatePersonalProductInput,
  CreatePersonalProductSchema,
  type CreateRecipeInput,
  type MacroProfile,
  type MealPlanEntryResponse,
  MealPlanEntryResponseSchema,
  type MealSlot,
  type ProductResponse,
  ProductResponseSchema,
  type RecipeResponse,
  RecipeResponseSchema,
  type UpdateUserPreferencesInput,
} from '@kajet/shared-contracts';
import { type APIResponse, type Page } from '@playwright/test';

/**
 * API-side seeding for the planner specs (the repo's hybrid backend strategy): recipes,
 * meal-plan entries, personal products, and user preferences are prepared through the real
 * HTTP seam with the signed-in browser session cookie, so specs start from a known state
 * without driving every setup click through the UI.
 */

async function expectOk(response: APIResponse, what: string): Promise<void> {
  if (!response.ok()) {
    const body = await response.text();
    throw new Error(`Failed to ${what} (${response.status()}): ${body}`);
  }
}

/** A one-step original recipe; `macros` overrides the per-portion macro table, `defaultSlots` the slot priorities. */
export function plannerRecipePayload(
  title: string,
  options: {
    withMacros?: boolean;
    baseServings?: number;
    unitConversions?: CreateRecipeInput['unitConversions'];
    macros?: MacroProfile;
    defaultSlots?: MealSlot[];
  } = {}
): CreateRecipeInput {
  const {
    withMacros = true,
    baseServings = 2,
    unitConversions = {},
    macros = { kcal: 300, proteinG: 20, carbsG: 30, fatG: 10 },
    defaultSlots = ['breakfast'],
  } = options;
  return {
    title,
    sourceType: 'original',
    isPublic: false,
    defaultSlots,
    activeTimeMinutes: 5,
    totalTimeMinutes: 15,
    baseServings,
    tags: [],
    equipment: [],
    unitConversions,
    ...(withMacros ? { perPortionMacrosOverride: macros } : {}),
    ingredients: [
      {
        id: 'ing-1',
        customName: 'Chopped tomatoes',
        quantity: 400,
        unit: 'g',
        aisle: 'produce',
        optional: false,
        isStaple: false,
      },
    ],
    steps: [
      {
        id: 'step-1',
        order: 0,
        label: 'Simmer sauce',
        stepText: 'Simmer the sauce until thick.',
        isBackground: false,
        ingredientIds: ['ing-1'],
      },
    ],
  };
}

export async function createPlannerRecipe(page: Page, payload: CreateRecipeInput): Promise<RecipeResponse> {
  const response = await page.request.post('/api/recipes', { data: payload });
  await expectOk(response, `create recipe "${payload.title}"`);
  return RecipeResponseSchema.parse(await response.json());
}

export async function createMealPlanEntry(page: Page, input: CreateMealPlanEntryInput): Promise<MealPlanEntryResponse> {
  const response = await page.request.post('/api/meal-plans', { data: input });
  await expectOk(response, 'create meal-plan entry');
  return MealPlanEntryResponseSchema.parse(await response.json());
}

export async function listMealPlanWeek(page: Page, weekStart: string): Promise<MealPlanEntryResponse[]> {
  const response = await page.request.get(`/api/meal-plans?weekStart=${weekStart}`);
  await expectOk(response, 'list meal-plan week');
  return MealPlanEntryResponseSchema.array().parse(await response.json());
}

export async function deleteMealPlanEntry(page: Page, entryId: string): Promise<void> {
  const response = await page.request.delete(`/api/meal-plans/${entryId}`);
  await expectOk(response, 'delete meal-plan entry');
}

/** Seeds a per-serving personal Quick Product (`defaultUnit: 'pcs'`, `gramsPerPiece: 100`, matching `saveQuickAsProduct`). */
export function personalProductPayload(name: string, macros: MacroProfile): CreatePersonalProductInput {
  return CreatePersonalProductSchema.parse({ name, defaultUnit: 'pcs', gramsPerPiece: 100, macrosPer100g: macros });
}

export async function createPersonalProduct(page: Page, input: CreatePersonalProductInput): Promise<ProductResponse> {
  const response = await page.request.post('/api/products', { data: input });
  await expectOk(response, `create personal product "${input.name}"`);
  return ProductResponseSchema.parse(await response.json());
}

export async function listPersonalProducts(page: Page): Promise<ProductResponse[]> {
  const response = await page.request.get('/api/products');
  await expectOk(response, 'list personal products');
  return ProductResponseSchema.array().parse(await response.json());
}

/** Switches the member's app mode and optionally macro goals through the real preferences endpoint. */
export async function updateUserPreferences(page: Page, preferences: UpdateUserPreferencesInput): Promise<void> {
  const response = await page.request.patch('/api/users/me', { data: preferences });
  await expectOk(response, 'update user preferences');
}

export const DEFAULT_GOALS: MacroProfile = { kcal: 2000, proteinG: 120, carbsG: 250, fatG: 70 };

/**
 * Signs the page into Macro Mode through the API and reloads so the app bootstraps with
 * `appMode: 'macro'` (the switch in the shell/profile stays the UI-level proof).
 */
export async function startInMacroMode(page: Page, goals: MacroProfile | null = null): Promise<void> {
  await updateUserPreferences(page, {
    appMode: 'macro',
    ...(goals
      ? {
          dailyKcalGoal: goals.kcal,
          dailyProteinGoal: goals.proteinG,
          dailyCarbsGoal: goals.carbsG,
          dailyFatGoal: goals.fatG,
        }
      : {}),
  });
  await page.reload();
}
