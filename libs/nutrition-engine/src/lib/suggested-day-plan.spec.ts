import { describe, expect, it } from 'vitest';

import { buildSuggestedDayPlan, type SuggestableRecipe } from '../index.js';

function recipe(overrides: Partial<SuggestableRecipe> & { id: string }): SuggestableRecipe {
  return {
    title: `Recipe ${overrides.id}`,
    imageUrl: null,
    totalTimeMinutes: 20,
    baseServings: 2,
    defaultSlots: [],
    cachedPerPortionMacros: { kcal: 300, proteinG: 10, carbsG: 30, fatG: 10 },
    ...overrides,
  };
}

describe('buildSuggestedDayPlan', () => {
  const dayRecipes = [
    recipe({
      id: 'r-breakfast-oat',
      defaultSlots: ['breakfast'],
      cachedPerPortionMacros: { kcal: 350, proteinG: 12, carbsG: 55, fatG: 8 },
    }),
    recipe({
      id: 'r-lunch-chicken',
      defaultSlots: ['lunch_dinner'],
      cachedPerPortionMacros: { kcal: 550, proteinG: 40, carbsG: 45, fatG: 15 },
    }),
    recipe({
      id: 'r-supper-soup',
      defaultSlots: ['supper'],
      cachedPerPortionMacros: { kcal: 300, proteinG: 15, carbsG: 30, fatG: 10 },
    }),
    recipe({
      id: 'r-snack-toast',
      defaultSlots: ['snack_other'],
      cachedPerPortionMacros: { kcal: 150, proteinG: 4, carbsG: 20, fatG: 5 },
    }),
    recipe({
      id: 'r-anywhere',
      defaultSlots: [],
      cachedPerPortionMacros: { kcal: 800, proteinG: 30, carbsG: 60, fatG: 40 },
    }),
  ];

  it('should evaluate all four canonical slots in replace mode, occupied ones included', () => {
    const plan = buildSuggestedDayPlan({
      mode: 'replace',
      recipes: dayRecipes,
      occupiedSlots: ['breakfast', 'snack_other'],
      dailyKcalGoal: null,
    });

    expect(plan.picks.map(pick => pick.slot)).toEqual(['breakfast', 'lunch_dinner', 'supper', 'snack_other']);
    expect(plan.picks.map(pick => pick.recipeId)).toEqual([
      'r-breakfast-oat',
      'r-lunch-chicken',
      'r-supper-soup',
      'r-snack-toast',
    ]);
    expect(plan.occupiedSlots).toEqual(['breakfast', 'snack_other']);
  });

  it('should evaluate only unoccupied slots in fill_empty mode', () => {
    const plan = buildSuggestedDayPlan({
      mode: 'fill_empty',
      recipes: dayRecipes,
      occupiedSlots: ['breakfast', 'supper'],
      dailyKcalGoal: null,
    });

    expect(plan.picks.map(pick => [pick.slot, pick.recipeId])).toEqual([
      ['lunch_dinner', 'r-lunch-chicken'],
      ['snack_other', 'r-snack-toast'],
    ]);
  });

  it('should apply default portions rounded to half steps with one portion eaten', () => {
    const plan = buildSuggestedDayPlan({
      mode: 'replace',
      recipes: [
        recipe({ id: 'r-odd', defaultSlots: ['breakfast'], baseServings: 2.4 }),
        recipe({ id: 'r-whole', defaultSlots: ['lunch_dinner'], baseServings: 3 }),
      ],
      dailyKcalGoal: null,
    });

    expect(plan.picks[0]).toMatchObject({
      slot: 'breakfast',
      recipeId: 'r-odd',
      cookPortions: 2.5,
      eatPortions: 1,
      eatUnit: 'portion',
    });
    expect(plan.picks[1]).toMatchObject({
      slot: 'lunch_dinner',
      recipeId: 'r-whole',
      cookPortions: 3,
      eatPortions: 1,
      eatUnit: 'portion',
    });
  });

  it('should tailor fill_empty picks to the remaining budget and sum totals over existing meals', () => {
    const plan = buildSuggestedDayPlan({
      mode: 'fill_empty',
      recipes: [
        recipe({ id: 'r-400', cachedPerPortionMacros: { kcal: 400, proteinG: 10, carbsG: 40, fatG: 10 } }),
        recipe({ id: 'r-800', cachedPerPortionMacros: { kcal: 800, proteinG: 20, carbsG: 60, fatG: 20 } }),
        recipe({ id: 'r-1450', cachedPerPortionMacros: { kcal: 1450, proteinG: 30, carbsG: 100, fatG: 50 } }),
      ],
      occupiedSlots: ['breakfast', 'lunch_dinner'],
      dailyKcalGoal: 1500,
      existingDayMacros: { kcal: 500, proteinG: 20, carbsG: 50, fatG: 15 },
    });

    // Remaining budget 1000: supper takes the 800 kcal recipe (closest to 1000),
    // snack then takes the 400 kcal recipe closest to the remaining 200.
    expect(plan.picks.map(pick => [pick.slot, pick.recipeId, pick.macros?.kcal])).toEqual([
      ['supper', 'r-800', 800],
      ['snack_other', 'r-400', 400],
    ]);
    expect(plan.totals).toEqual({ kcal: 1700, proteinG: 50, carbsG: 150, fatG: 45 });
  });

  it('should target the full daily goal in replace mode because existing meals are replaced', () => {
    const plan = buildSuggestedDayPlan({
      mode: 'replace',
      recipes: [
        recipe({ id: 'r-400', cachedPerPortionMacros: { kcal: 400, proteinG: 10, carbsG: 40, fatG: 10 } }),
        recipe({ id: 'r-800', cachedPerPortionMacros: { kcal: 800, proteinG: 20, carbsG: 60, fatG: 20 } }),
        recipe({ id: 'r-1450', cachedPerPortionMacros: { kcal: 1450, proteinG: 30, carbsG: 100, fatG: 50 } }),
      ],
      dailyKcalGoal: 1500,
      existingDayMacros: { kcal: 500, proteinG: 20, carbsG: 50, fatG: 15 },
    });

    // Budget 1500: breakfast takes r-1450, lunch r-400, supper r-800; snack stays
    // empty because every recipe is already used, and totals cover the picks only.
    expect(plan.picks.map(pick => [pick.slot, pick.recipeId])).toEqual([
      ['breakfast', 'r-1450'],
      ['lunch_dinner', 'r-400'],
      ['supper', 'r-800'],
    ]);
    expect(plan.totals.kcal).toBe(2650);
  });

  it('should deprioritize null-macro recipes in Macro Mode yet still fill slots with them', () => {
    const plan = buildSuggestedDayPlan({
      mode: 'replace',
      recipes: [
        recipe({
          id: 'r-known',
          defaultSlots: ['breakfast'],
          cachedPerPortionMacros: { kcal: 300, proteinG: 10, carbsG: 30, fatG: 10 },
        }),
        recipe({ id: 'r-unknown', defaultSlots: ['breakfast'], cachedPerPortionMacros: null }),
      ],
      dailyKcalGoal: 1000,
    });

    expect(plan.picks.map(pick => [pick.slot, pick.recipeId, pick.macros])).toEqual([
      ['breakfast', 'r-known', { kcal: 300, proteinG: 10, carbsG: 30, fatG: 10 }],
      ['lunch_dinner', 'r-unknown', null],
    ]);
    expect(plan.missingMacroSlots).toEqual(['lunch_dinner']);
  });

  it('should prioritize slot matches and deprioritize recently planned recipes in Simple Mode', () => {
    const plan = buildSuggestedDayPlan({
      mode: 'replace',
      recipes: [
        recipe({ id: 'r-match-recent', defaultSlots: ['breakfast'] }),
        recipe({ id: 'r-match-fresh', defaultSlots: ['breakfast'] }),
        recipe({ id: 'r-nomatch-fresh', defaultSlots: [] }),
      ],
      recentlyPlanned: [{ recipeId: 'r-match-recent', daysAgo: 3 }],
      dailyKcalGoal: null,
      seed: 4,
    });

    expect(plan.picks.map(pick => [pick.slot, pick.recipeId])).toEqual([
      ['breakfast', 'r-match-fresh'],
      ['lunch_dinner', 'r-nomatch-fresh'],
      ['supper', 'r-match-recent'],
    ]);
  });

  it('should never pick the same recipe for two slots in one day plan', () => {
    const plan = buildSuggestedDayPlan({
      mode: 'replace',
      recipes: [
        recipe({ id: 'r-only', defaultSlots: ['breakfast', 'lunch_dinner'] }),
        recipe({ id: 'r-second', defaultSlots: ['breakfast'] }),
      ],
      dailyKcalGoal: null,
    });

    const recipeIds = plan.picks.map(pick => pick.recipeId);
    expect(recipeIds).toHaveLength(2);
    expect(new Set(recipeIds).size).toBe(2);
  });

  it('should never re-pick a recipe already planned on the day in fill_empty mode (Simple Mode)', () => {
    const plan = buildSuggestedDayPlan({
      mode: 'fill_empty',
      recipes: [
        recipe({ id: 'r-planned-toast', defaultSlots: ['lunch_dinner'] }),
        recipe({ id: 'r-fresh-oat', defaultSlots: [] }),
      ],
      occupiedSlots: ['breakfast'],
      existingRecipeIds: ['r-planned-toast'],
      dailyKcalGoal: null,
    });

    expect(plan.picks.map(pick => [pick.slot, pick.recipeId])).toEqual([['lunch_dinner', 'r-fresh-oat']]);
  });

  it('should never re-pick a recipe already planned on the day in fill_empty mode (Macro Mode)', () => {
    const plan = buildSuggestedDayPlan({
      mode: 'fill_empty',
      recipes: [
        recipe({
          id: 'r-planned-soup',
          defaultSlots: ['supper'],
          cachedPerPortionMacros: { kcal: 950, proteinG: 30, carbsG: 90, fatG: 40 },
        }),
        recipe({
          id: 'r-fresh-salad',
          defaultSlots: [],
          cachedPerPortionMacros: { kcal: 300, proteinG: 10, carbsG: 30, fatG: 10 },
        }),
      ],
      occupiedSlots: ['breakfast'],
      existingRecipeIds: ['r-planned-soup'],
      dailyKcalGoal: 1000,
      existingDayMacros: { kcal: 400, proteinG: 20, carbsG: 50, fatG: 15 },
    });

    expect(plan.picks.map(pick => [pick.slot, pick.recipeId])).toEqual([['lunch_dinner', 'r-fresh-salad']]);
  });

  it('should allow re-picking a recipe already planned on the day in replace mode', () => {
    const plan = buildSuggestedDayPlan({
      mode: 'replace',
      recipes: [
        recipe({ id: 'r-planned-oat', defaultSlots: ['breakfast'] }),
        recipe({ id: 'r-toast', defaultSlots: [] }),
      ],
      existingRecipeIds: ['r-planned-oat'],
      dailyKcalGoal: null,
    });

    expect(plan.picks[0]).toMatchObject({ slot: 'breakfast', recipeId: 'r-planned-oat' });
  });

  it('should keep the whole plan deterministic for the same seed', () => {
    const recipes = Array.from({ length: 6 }, (_, index) => recipe({ id: `r-${index}` }));

    const first = buildSuggestedDayPlan({ mode: 'replace', recipes, dailyKcalGoal: null, seed: 1 });
    const repeat = buildSuggestedDayPlan({ mode: 'replace', recipes, dailyKcalGoal: null, seed: 1 });

    expect(repeat).toEqual(first);
  });

  it('should reject an invalid seed', () => {
    expect(() => buildSuggestedDayPlan({ mode: 'replace', recipes: [], dailyKcalGoal: null, seed: -2 })).toThrow(
      RangeError
    );
  });
});
