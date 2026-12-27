import type { SuggestDayResponse, SuggestedDayPick } from '@kajet/shared-contracts';

/** The plan date every Suggest Day dialog fixture previews against. */
export const SUGGEST_DAY_PLAN_DATE = '2026-12-14';

export function suggestDayPick(overrides: Partial<SuggestedDayPick> = {}): SuggestedDayPick {
  return {
    slot: 'breakfast',
    recipeId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    title: 'Oatmeal with berries',
    imageUrl: null,
    totalTimeMinutes: 12,
    cookPortions: 2,
    eatPortions: 1,
    eatUnit: 'portion',
    macros: { kcal: 320, proteinG: 10, carbsG: 58, fatG: 6 },
    ...overrides,
  };
}

export function suggestDayFullPicks(): SuggestedDayPick[] {
  return [
    suggestDayPick(),
    suggestDayPick({
      slot: 'lunch_dinner',
      recipeId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      title: 'Chicken and rice',
      totalTimeMinutes: 35,
      macros: { kcal: 510, proteinG: 42, carbsG: 54, fatG: 13 },
    }),
    suggestDayPick({
      slot: 'supper',
      recipeId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      title: 'Shakshuka with Feta',
      totalTimeMinutes: 25,
      macros: { kcal: 410, proteinG: 20, carbsG: 15, fatG: 28 },
    }),
    suggestDayPick({
      slot: 'snack_other',
      recipeId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      title: 'Sweet potato fries',
      totalTimeMinutes: 30,
      macros: { kcal: 360, proteinG: 4, carbsG: 60, fatG: 10 },
    }),
  ];
}

export function suggestDayResponse(overrides: Partial<SuggestDayResponse> = {}): SuggestDayResponse {
  return {
    planDate: SUGGEST_DAY_PLAN_DATE,
    mode: 'replace',
    picks: suggestDayFullPicks(),
    occupiedSlots: [],
    totals: { kcal: 1600, proteinG: 76, carbsG: 187, fatG: 57 },
    missingMacroSlots: [],
    dailyKcalGoal: 1850,
    ...overrides,
  };
}
