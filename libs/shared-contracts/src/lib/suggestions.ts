import { z } from 'zod';

import { DateStringSchema, MealSlotSchema } from './meal-plan';
import { MacroProfileSchema } from './nutrition';
import { EatUnitSchema, HalfStepPositiveNumberSchema } from './units';
import { HttpUrlSchema } from './url';

/**
 * Smart Suggestions contracts (Slice 5, #71/#72): Slot Suggestion, Lighter
 * Swap, and Suggest Day request/response schemas shared by the API and web.
 */

export const SlotSuggestionQuerySchema = z.object({
  date: DateStringSchema,
  slot: MealSlotSchema,
  limit: z.coerce.number().int().positive().default(10),
  seed: z.coerce.number().int().nonnegative().default(0),
});
export type SlotSuggestionQuery = z.infer<typeof SlotSuggestionQuerySchema>;

export const SlotSuggestionItemSchema = z.object({
  recipeId: z.string().uuid(),
  title: z.string().min(1).max(180),
  imageUrl: HttpUrlSchema.nullable(),
  totalTimeMinutes: z.number().int().nonnegative(),
  baseServings: z.number().positive(),
  matchesSlot: z.boolean(),
  alreadyPlannedToday: z.boolean(),
  /** Days before `planDate` the Recipe was last planned (1-3); `null` when not planned recently. */
  recentlyPlannedDaysAgo: z.number().int().positive().nullable(),
  macrosPerPortion: MacroProfileSchema.nullable(),
});
export type SlotSuggestionItem = z.infer<typeof SlotSuggestionItemSchema>;

export const SlotSuggestionResponseSchema = z.object({
  planDate: DateStringSchema,
  slot: MealSlotSchema,
  /** `true` when fewer than 3 owned Recipes matched the slot and all owned Recipes were included. */
  usedFallback: z.boolean(),
  items: z.array(SlotSuggestionItemSchema),
});
export type SlotSuggestionResponse = z.infer<typeof SlotSuggestionResponseSchema>;

export const LighterSwapQuerySchema = z.object({
  entryId: z.string().uuid(),
});
export type LighterSwapQuery = z.infer<typeof LighterSwapQuerySchema>;

export const LighterSwapCandidateKindSchema = z.enum(['self_reduction', 'recipe']);
export type LighterSwapCandidateKind = z.infer<typeof LighterSwapCandidateKindSchema>;

export const LighterSwapCandidateSchema = z.object({
  kind: LighterSwapCandidateKindSchema,
  recipeId: z.string().uuid(),
  title: z.string().min(1).max(180),
  imageUrl: HttpUrlSchema.nullable(),
  totalTimeMinutes: z.number().int().nonnegative(),
  /** Always `1` with `eatUnit: 'portion'` — swaps reset the Eat Portions. */
  eatPortions: z.number().positive(),
  eatUnit: EatUnitSchema,
  kcal: z.number().nonnegative(),
  proteinG: z.number().nonnegative(),
  carbsG: z.number().nonnegative(),
  fatG: z.number().nonnegative(),
  kcalSaved: z.number().nonnegative(),
  fitsDailyGoal: z.boolean(),
});
export type LighterSwapCandidate = z.infer<typeof LighterSwapCandidateSchema>;

export const LighterSwapResponseSchema = z.object({
  targetEntryId: z.string().uuid(),
  targetSlot: MealSlotSchema,
  targetRecipeId: z.string().uuid(),
  targetTitle: z.string().min(1).max(180),
  currentKcal: z.number().nonnegative(),
  dailyKcal: z.number().nonnegative(),
  /** `null` in Simple Mode or when the Member has no daily kcal goal. */
  dailyKcalGoal: z.number().nonnegative().nullable(),
  overKcal: z.number().nonnegative(),
  candidates: z.array(LighterSwapCandidateSchema),
});
export type LighterSwapResponse = z.infer<typeof LighterSwapResponseSchema>;

export const SuggestDayModeSchema = z.enum(['replace', 'fill_empty']);
export type SuggestDayMode = z.infer<typeof SuggestDayModeSchema>;

export const SuggestDayRequestSchema = z.object({
  planDate: DateStringSchema,
  mode: SuggestDayModeSchema.default('replace'),
  seed: z.number().int().nonnegative().default(0),
});
export type SuggestDayRequest = z.infer<typeof SuggestDayRequestSchema>;

export const SuggestedDayPickSchema = z.object({
  slot: MealSlotSchema,
  recipeId: z.string().uuid(),
  title: z.string().min(1).max(180),
  imageUrl: HttpUrlSchema.nullable(),
  totalTimeMinutes: z.number().int().nonnegative(),
  cookPortions: HalfStepPositiveNumberSchema,
  eatPortions: z.number().positive(),
  eatUnit: EatUnitSchema,
  /** `null` when the picked Recipe's macros are unavailable (totals stay incomplete there). */
  macros: MacroProfileSchema.nullable(),
});
export type SuggestedDayPick = z.infer<typeof SuggestedDayPickSchema>;

export const SuggestDayResponseSchema = z.object({
  planDate: DateStringSchema,
  mode: SuggestDayModeSchema,
  picks: z.array(SuggestedDayPickSchema),
  /** Slots already occupied on `planDate`. */
  occupiedSlots: z.array(MealSlotSchema),
  /** Projected day totals after applying the picks. */
  totals: MacroProfileSchema,
  /** Slots whose picked Recipe has unavailable macros. */
  missingMacroSlots: z.array(MealSlotSchema),
  dailyKcalGoal: z.number().nonnegative().nullable(),
});
export type SuggestDayResponse = z.infer<typeof SuggestDayResponseSchema>;

export const ApplySuggestedDaySchema = z
  .object({
    planDate: DateStringSchema,
    mode: SuggestDayModeSchema.default('replace'),
    picks: z
      .array(
        z.object({
          slot: MealSlotSchema,
          recipeId: z.string().uuid(),
        })
      )
      .min(1),
  })
  .superRefine((payload, ctx) => {
    const seenSlots = new Set<string>();
    for (const pick of payload.picks) {
      if (seenSlots.has(pick.slot)) {
        ctx.addIssue({
          code: 'custom',
          path: ['picks'],
          message: `Duplicate slot "${pick.slot}" in suggested-day picks`,
        });
      }
      seenSlots.add(pick.slot);
    }
  });
export type ApplySuggestedDayInput = z.infer<typeof ApplySuggestedDaySchema>;
