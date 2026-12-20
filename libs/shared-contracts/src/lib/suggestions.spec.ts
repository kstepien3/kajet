import { describe, expect, it } from 'vitest';

import {
  ApplySuggestedDaySchema,
  LighterSwapCandidateSchema,
  LighterSwapQuerySchema,
  LighterSwapResponseSchema,
  SlotSuggestionItemSchema,
  SlotSuggestionQuerySchema,
  SlotSuggestionResponseSchema,
  SuggestDayModeSchema,
  SuggestDayRequestSchema,
  SuggestDayResponseSchema,
  SuggestedDayPickSchema,
} from '../index';

const RECIPE_ID = '550e8400-e29b-41d4-a716-446655440000';
const ENTRY_ID = '550e8400-e29b-41d4-a716-446655440001';
const MACROS = { kcal: 320, proteinG: 8.5, carbsG: 34, fatG: 16.5 };

describe('SlotSuggestionQuerySchema', () => {
  it('should default limit to 10 and seed to 0', () => {
    const parsed = SlotSuggestionQuerySchema.parse({ date: '2026-12-07', slot: 'breakfast' });
    expect(parsed).toEqual({ date: '2026-12-07', slot: 'breakfast', limit: 10, seed: 0 });
  });

  it('should coerce numeric query strings for limit and seed', () => {
    const parsed = SlotSuggestionQuerySchema.parse({ date: '2026-12-07', slot: 'snack_other', limit: '5', seed: '3' });
    expect(parsed.limit).toBe(5);
    expect(parsed.seed).toBe(3);
  });

  it('should reject malformed dates, slots, and seeds', () => {
    expect(SlotSuggestionQuerySchema.safeParse({ date: '07-12-2026', slot: 'breakfast' }).success).toBe(false);
    expect(SlotSuggestionQuerySchema.safeParse({ slot: 'breakfast' }).success).toBe(false);
    expect(SlotSuggestionQuerySchema.safeParse({ date: '2026-12-07', slot: 'dessert' }).success).toBe(false);
    expect(SlotSuggestionQuerySchema.safeParse({ date: '2026-12-07', slot: 'breakfast', seed: -1 }).success).toBe(
      false
    );
    expect(SlotSuggestionQuerySchema.safeParse({ date: '2026-12-07', slot: 'breakfast', seed: 1.5 }).success).toBe(
      false
    );
    expect(SlotSuggestionQuerySchema.safeParse({ date: '2026-12-07', slot: 'breakfast', seed: 'abc' }).success).toBe(
      false
    );
    expect(SlotSuggestionQuerySchema.safeParse({ date: '2026-12-07', slot: 'breakfast', limit: 0 }).success).toBe(
      false
    );
  });
});

describe('SlotSuggestionItemSchema and SlotSuggestionResponseSchema', () => {
  const item = {
    recipeId: RECIPE_ID,
    title: 'Oatmeal with berries',
    imageUrl: 'https://example.com/oatmeal.jpeg',
    totalTimeMinutes: 15,
    baseServings: 2,
    matchesSlot: true,
    alreadyPlannedToday: false,
    recentlyPlannedDaysAgo: 2,
    macrosPerPortion: MACROS,
  };

  it('should accept a fully populated suggestion item', () => {
    expect(SlotSuggestionItemSchema.safeParse(item).success).toBe(true);
  });

  it('should allow null image, recent-planning marker, and unavailable macros', () => {
    expect(
      SlotSuggestionItemSchema.safeParse({
        ...item,
        imageUrl: null,
        recentlyPlannedDaysAgo: null,
        macrosPerPortion: null,
      }).success
    ).toBe(true);
  });

  it('should reject invalid ids, non-web images, and non-positive recency', () => {
    expect(SlotSuggestionItemSchema.safeParse({ ...item, recipeId: 'not-a-uuid' }).success).toBe(false);
    expect(SlotSuggestionItemSchema.safeParse({ ...item, imageUrl: 'javascript:alert(1)' }).success).toBe(false);
    expect(SlotSuggestionItemSchema.safeParse({ ...item, recentlyPlannedDaysAgo: 0 }).success).toBe(false);
    expect(SlotSuggestionItemSchema.safeParse({ ...item, recentlyPlannedDaysAgo: -1 }).success).toBe(false);
  });

  it('should validate the slot suggestion response envelope', () => {
    const response = { planDate: '2026-12-07', slot: 'breakfast', usedFallback: true, items: [item] };
    expect(SlotSuggestionResponseSchema.safeParse(response).success).toBe(true);
    expect(SlotSuggestionResponseSchema.safeParse({ ...response, usedFallback: 'yes' }).success).toBe(false);
    expect(SlotSuggestionResponseSchema.safeParse({ ...response, items: undefined }).success).toBe(false);
  });
});

describe('LighterSwap contracts', () => {
  const candidate = {
    kind: 'self_reduction',
    recipeId: RECIPE_ID,
    title: 'Oatmeal with berries',
    imageUrl: null,
    totalTimeMinutes: 15,
    eatPortions: 1,
    eatUnit: 'portion',
    kcal: 320,
    proteinG: 8.5,
    carbsG: 34,
    fatG: 16.5,
    kcalSaved: 280,
    fitsDailyGoal: true,
  };

  it('should require a UUID entry id on the query', () => {
    expect(LighterSwapQuerySchema.safeParse({ entryId: ENTRY_ID }).success).toBe(true);
    expect(LighterSwapQuerySchema.safeParse({ entryId: 'not-a-uuid' }).success).toBe(false);
    expect(LighterSwapQuerySchema.safeParse({}).success).toBe(false);
  });

  it('should accept both candidate kinds and reject unknown kinds', () => {
    expect(LighterSwapCandidateSchema.safeParse(candidate).success).toBe(true);
    expect(LighterSwapCandidateSchema.safeParse({ ...candidate, kind: 'recipe' }).success).toBe(true);
    expect(LighterSwapCandidateSchema.safeParse({ ...candidate, kind: 'diet' }).success).toBe(false);
  });

  it('should reject negative savings and unknown eat units on candidates', () => {
    expect(LighterSwapCandidateSchema.safeParse({ ...candidate, kcalSaved: -1 }).success).toBe(false);
    expect(LighterSwapCandidateSchema.safeParse({ ...candidate, eatUnit: 'pcs' }).success).toBe(false);
  });

  it('should validate the lighter swap response with nullable daily goal', () => {
    const response = {
      targetEntryId: ENTRY_ID,
      targetSlot: 'lunch_dinner',
      targetRecipeId: RECIPE_ID,
      targetTitle: 'Oatmeal with berries',
      currentKcal: 600,
      dailyKcal: 2200,
      dailyKcalGoal: 2000,
      overKcal: 200,
      candidates: [candidate],
    };
    expect(LighterSwapResponseSchema.safeParse(response).success).toBe(true);
    expect(LighterSwapResponseSchema.safeParse({ ...response, dailyKcalGoal: null }).success).toBe(true);
    expect(LighterSwapResponseSchema.safeParse({ ...response, overKcal: -5 }).success).toBe(false);
    expect(
      LighterSwapResponseSchema.safeParse({ ...response, candidates: [{ ...candidate, kind: 'diet' }] }).success
    ).toBe(false);
  });
});

describe('SuggestDay contracts', () => {
  const pick = {
    slot: 'breakfast',
    recipeId: RECIPE_ID,
    title: 'Oatmeal with berries',
    imageUrl: null,
    totalTimeMinutes: 15,
    cookPortions: 2.5,
    eatPortions: 1,
    eatUnit: 'portion',
    macros: MACROS,
  };

  it('should accept only replace and fill_empty modes', () => {
    expect(SuggestDayModeSchema.safeParse('replace').success).toBe(true);
    expect(SuggestDayModeSchema.safeParse('fill_empty').success).toBe(true);
    expect(SuggestDayModeSchema.safeParse('merge').success).toBe(false);
    expect(SuggestDayModeSchema.safeParse('append').success).toBe(false);
  });

  it('should default the request mode to replace and seed to 0', () => {
    const parsed = SuggestDayRequestSchema.parse({ planDate: '2026-12-07' });
    expect(parsed).toEqual({ planDate: '2026-12-07', mode: 'replace', seed: 0 });

    expect(SuggestDayRequestSchema.safeParse({ planDate: '2026-12-07', mode: 'fill_empty', seed: 7 }).success).toBe(
      true
    );
    expect(SuggestDayRequestSchema.safeParse({ planDate: '2026-12-07', seed: -1 }).success).toBe(false);
    expect(SuggestDayRequestSchema.safeParse({ mode: 'replace' }).success).toBe(false);
  });

  it('should enforce 0.5-step cook portions and nullable macros on picks', () => {
    expect(SuggestedDayPickSchema.safeParse(pick).success).toBe(true);
    expect(SuggestedDayPickSchema.safeParse({ ...pick, macros: null }).success).toBe(true);
    expect(SuggestedDayPickSchema.safeParse({ ...pick, cookPortions: 1.3 }).success).toBe(false);
    expect(SuggestedDayPickSchema.safeParse({ ...pick, eatUnit: 'pcs' }).success).toBe(false);
  });

  it('should validate the suggested day response envelope', () => {
    const response = {
      planDate: '2026-12-07',
      mode: 'fill_empty',
      picks: [pick],
      occupiedSlots: ['breakfast'],
      totals: { kcal: 1400, proteinG: 40, carbsG: 150, fatG: 45 },
      missingMacroSlots: [],
      dailyKcalGoal: 2000,
    };
    expect(SuggestDayResponseSchema.safeParse(response).success).toBe(true);
    expect(SuggestDayResponseSchema.safeParse({ ...response, dailyKcalGoal: null }).success).toBe(true);
    expect(SuggestDayResponseSchema.safeParse({ ...response, mode: 'merge' }).success).toBe(false);
  });

  it('should require at least one pick with unique slots on apply', () => {
    expect(ApplySuggestedDaySchema.safeParse({ planDate: '2026-12-07', picks: [] }).success).toBe(false);

    expect(
      ApplySuggestedDaySchema.safeParse({
        planDate: '2026-12-07',
        picks: [
          { slot: 'breakfast', recipeId: RECIPE_ID },
          { slot: 'snack_other', recipeId: RECIPE_ID },
        ],
      }).success
    ).toBe(true);

    expect(
      ApplySuggestedDaySchema.safeParse({
        planDate: '2026-12-07',
        mode: 'fill_empty',
        picks: [
          { slot: 'breakfast', recipeId: RECIPE_ID },
          { slot: 'breakfast', recipeId: RECIPE_ID },
        ],
      }).success
    ).toBe(false);

    expect(
      ApplySuggestedDaySchema.safeParse({
        planDate: '2026-12-07',
        picks: [{ slot: 'breakfast', recipeId: 'not-a-uuid' }],
      }).success
    ).toBe(false);
  });

  it('should default the apply mode to replace', () => {
    const parsed = ApplySuggestedDaySchema.parse({
      planDate: '2026-12-07',
      picks: [{ slot: 'breakfast', recipeId: RECIPE_ID }],
    });
    expect(parsed.mode).toBe('replace');
  });
});
