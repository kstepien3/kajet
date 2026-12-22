import { describe, expect, it } from 'vitest';

import { rankLighterSwaps, rankSlotSuggestions, type SuggestableRecipe } from '../index.js';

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

describe('rankSlotSuggestions', () => {
  it('should prioritize recipes whose defaultSlots include the requested slot', () => {
    const recipes = [
      recipe({ id: 'r-supper', defaultSlots: ['supper'] }),
      recipe({ id: 'r-breakfast-1', defaultSlots: ['breakfast'] }),
      recipe({ id: 'r-snack', defaultSlots: ['snack_other'] }),
      recipe({ id: 'r-breakfast-2', defaultSlots: ['breakfast', 'snack_other'] }),
      recipe({ id: 'r-breakfast-3', defaultSlots: ['breakfast'] }),
    ];

    const ranking = rankSlotSuggestions({ slot: 'breakfast', recipes });

    expect(ranking.usedFallback).toBe(false);
    expect(ranking.items).toHaveLength(3);
    expect(ranking.items.map(item => item.recipeId).sort()).toEqual([
      'r-breakfast-1',
      'r-breakfast-2',
      'r-breakfast-3',
    ]);
    expect(ranking.items.every(item => item.matchesSlot)).toBe(true);
  });

  it('should fall back to all owned recipes when fewer than 3 match the slot', () => {
    const recipes = [
      recipe({ id: 'r-b1', defaultSlots: ['breakfast'] }),
      recipe({ id: 'r-b2', defaultSlots: ['breakfast'] }),
      recipe({ id: 'r-s1', defaultSlots: ['supper'] }),
      recipe({ id: 'r-s2', defaultSlots: ['supper'] }),
      recipe({ id: 'r-s3', defaultSlots: [] }),
    ];

    const ranking = rankSlotSuggestions({ slot: 'breakfast', recipes });

    expect(ranking.usedFallback).toBe(true);
    expect(ranking.items).toHaveLength(5);
    expect(
      ranking.items
        .slice(0, 2)
        .map(item => item.recipeId)
        .sort()
    ).toEqual(['r-b1', 'r-b2']);
  });

  it('should deprioritize recipes planned on the day and within the previous 3 days', () => {
    const recipes = [
      recipe({ id: 'r-today', defaultSlots: ['breakfast'] }),
      recipe({ id: 'r-fresh', defaultSlots: ['breakfast'] }),
      recipe({ id: 'r-recent', defaultSlots: ['breakfast'] }),
    ];

    const ranking = rankSlotSuggestions({
      slot: 'breakfast',
      recipes,
      plannedTodayRecipeIds: ['r-today'],
      recentlyPlanned: [{ recipeId: 'r-recent', daysAgo: 2 }],
    });

    expect(ranking.items.map(item => item.recipeId)).toEqual(['r-fresh', 'r-recent', 'r-today']);
    expect(ranking.items.map(item => item.alreadyPlannedToday)).toEqual([false, false, true]);
    expect(ranking.items.map(item => item.recentlyPlannedDaysAgo)).toEqual([null, 2, null]);
  });

  it('should keep the order identical for the same seed and reshuffle deterministically for a different seed', () => {
    // UUID-like ids: production recipe ids differ throughout, not only in a trailing character.
    const suffixes = ['a7c9', '3f2b', 'e1d4', '9b0c', '5a6f', 'c2e8', '7d1b', '4f9a'];
    const recipes = suffixes.map(suffix => recipe({ id: `r-${suffix}`, defaultSlots: ['breakfast'] }));

    const first = rankSlotSuggestions({ slot: 'breakfast', recipes, seed: 0 });
    const reversedInput = rankSlotSuggestions({ slot: 'breakfast', recipes: [...recipes].reverse(), seed: 0 });
    const reshuffled = rankSlotSuggestions({ slot: 'breakfast', recipes, seed: 7 });
    const reshuffledRepeat = rankSlotSuggestions({ slot: 'breakfast', recipes, seed: 7 });

    expect(reversedInput.items.map(item => item.recipeId)).toEqual(first.items.map(item => item.recipeId));
    expect(reshuffled.items.map(item => item.recipeId)).not.toEqual(first.items.map(item => item.recipeId));
    expect(reshuffledRepeat.items.map(item => item.recipeId)).toEqual(reshuffled.items.map(item => item.recipeId));
  });

  it('should cap items at the requested limit', () => {
    const recipes = Array.from({ length: 5 }, (_, index) => recipe({ id: `r-${index}`, defaultSlots: ['breakfast'] }));

    expect(rankSlotSuggestions({ slot: 'breakfast', recipes, limit: 2 }).items).toHaveLength(2);
    expect(rankSlotSuggestions({ slot: 'breakfast', recipes }).items).toHaveLength(5);
  });

  it('should reject invalid limit and seed values', () => {
    const recipes = [recipe({ id: 'r-1', defaultSlots: ['breakfast'] })];

    expect(() => rankSlotSuggestions({ slot: 'breakfast', recipes, limit: 0 })).toThrow(RangeError);
    expect(() => rankSlotSuggestions({ slot: 'breakfast', recipes, seed: -1 })).toThrow(RangeError);
    expect(() => rankSlotSuggestions({ slot: 'breakfast', recipes, seed: 1.5 })).toThrow(RangeError);
  });
});

describe('rankLighterSwaps', () => {
  const lighterTarget = {
    recipeId: 'r-target',
    title: 'Rich Oatmeal',
    imageUrl: null,
    totalTimeMinutes: 20,
    currentKcal: 600,
    eatPortions: 2,
    eatUnit: 'portion' as const,
    unitConversions: {},
    perPortionMacros: { kcal: 300, proteinG: 10, carbsG: 30, fatG: 10 },
  };

  it('should emit a self_reduction candidate when the eat multiplier is above 1 and one portion is strictly lighter', () => {
    const candidates = rankLighterSwaps({
      target: lighterTarget,
      candidates: [],
      dailyKcal: 2200,
      dailyKcalGoal: 2000,
    });

    expect(candidates).toEqual([
      {
        kind: 'self_reduction',
        recipeId: 'r-target',
        title: 'Rich Oatmeal',
        imageUrl: null,
        totalTimeMinutes: 20,
        eatPortions: 1,
        eatUnit: 'portion',
        kcal: 300,
        proteinG: 10,
        carbsG: 30,
        fatG: 10,
        kcalSaved: 300,
        fitsDailyGoal: true,
      },
    ]);
  });

  it('should omit the self_reduction candidate when the eat multiplier is 1 or less', () => {
    expect(
      rankLighterSwaps({
        target: { ...lighterTarget, eatPortions: 1, currentKcal: 300 },
        candidates: [],
        dailyKcal: 2200,
        dailyKcalGoal: 2000,
      })
    ).toEqual([]);

    expect(
      rankLighterSwaps({
        target: { ...lighterTarget, eatPortions: 0.5, currentKcal: 150 },
        candidates: [],
        dailyKcal: 2200,
        dailyKcalGoal: 2000,
      })
    ).toEqual([]);
  });

  it('should resolve the eat multiplier through unit conversions for piece eat units', () => {
    const candidates = rankLighterSwaps({
      target: {
        ...lighterTarget,
        eatPortions: 3,
        eatUnit: 'piece',
        unitConversions: { piecesPerPortion: 2 },
        currentKcal: 450,
      },
      candidates: [],
      dailyKcal: 1000,
      dailyKcalGoal: null,
    });

    expect(candidates).toHaveLength(1);
    expect(candidates[0]?.kind).toBe('self_reduction');
    expect(candidates[0]?.kcalSaved).toBe(150);
    expect(candidates[0]?.fitsDailyGoal).toBe(false);
  });

  it('should include only recipes with macros strictly below currentKcal and never duplicate the target as a recipe', () => {
    const candidates = rankLighterSwaps({
      target: lighterTarget,
      candidates: [
        recipe({ id: 'r-lighter', cachedPerPortionMacros: { kcal: 200, proteinG: 5, carbsG: 20, fatG: 5 } }),
        recipe({ id: 'r-equal', cachedPerPortionMacros: { kcal: 600, proteinG: 10, carbsG: 30, fatG: 10 } }),
        recipe({ id: 'r-heavier', cachedPerPortionMacros: { kcal: 900, proteinG: 20, carbsG: 40, fatG: 20 } }),
        recipe({ id: 'r-null-macros', cachedPerPortionMacros: null }),
        recipe({ id: 'r-target', cachedPerPortionMacros: { kcal: 300, proteinG: 10, carbsG: 30, fatG: 10 } }),
      ],
      dailyKcal: 2200,
      dailyKcalGoal: 2000,
    });

    expect(candidates.map(candidate => [candidate.kind, candidate.recipeId, candidate.kcalSaved])).toEqual([
      ['recipe', 'r-lighter', 400],
      ['self_reduction', 'r-target', 300],
    ]);
  });

  it('should flag fitsDailyGoal only when the swap brings the day to or under the goal', () => {
    const candidates = rankLighterSwaps({
      target: lighterTarget,
      candidates: [
        recipe({ id: 'r-small', cachedPerPortionMacros: { kcal: 550, proteinG: 10, carbsG: 30, fatG: 10 } }),
        recipe({ id: 'r-big', cachedPerPortionMacros: { kcal: 100, proteinG: 5, carbsG: 10, fatG: 2 } }),
      ],
      dailyKcal: 2200,
      dailyKcalGoal: 2000,
    });

    expect(candidates.map(candidate => [candidate.recipeId, candidate.kcalSaved, candidate.fitsDailyGoal])).toEqual([
      ['r-big', 500, true],
      ['r-target', 300, true],
      ['r-small', 50, false],
    ]);
  });

  it('should report fitsDailyGoal false for every candidate when the daily goal is null', () => {
    const candidates = rankLighterSwaps({
      target: lighterTarget,
      candidates: [
        recipe({ id: 'r-lighter', cachedPerPortionMacros: { kcal: 200, proteinG: 5, carbsG: 20, fatG: 5 } }),
      ],
      dailyKcal: 2200,
      dailyKcalGoal: null,
    });

    expect(candidates.every(candidate => candidate.fitsDailyGoal === false)).toBe(true);
  });

  it('should break equal kcalSaved ties deterministically by recipeId', () => {
    const candidates = rankLighterSwaps({
      target: lighterTarget,
      candidates: [
        recipe({ id: 'r-zed', cachedPerPortionMacros: { kcal: 400, proteinG: 10, carbsG: 30, fatG: 10 } }),
        recipe({ id: 'r-alpha', cachedPerPortionMacros: { kcal: 400, proteinG: 10, carbsG: 30, fatG: 10 } }),
      ],
      dailyKcal: 2200,
      dailyKcalGoal: null,
    });

    expect(candidates.map(candidate => [candidate.kind, candidate.recipeId])).toEqual([
      ['self_reduction', 'r-target'],
      ['recipe', 'r-alpha'],
      ['recipe', 'r-zed'],
    ]);
  });
});
