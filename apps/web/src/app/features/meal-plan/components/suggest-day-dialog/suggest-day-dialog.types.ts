import type { MealSlot } from '@kajet/shared-contracts';

/** One previewed Suggest Day pick with its user-facing strings already translated. */
export interface SuggestDayRowModel {
  readonly slot: MealSlot;
  readonly slotLabel: string;
  readonly imageUrl: string | null;
  readonly title: string;
  readonly timeMinutes: number;
  readonly macroText: string | null;
  readonly macrosUnavailable: boolean;
}
