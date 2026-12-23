import type {
  LighterSwapCandidate,
  LighterSwapResponse,
  MealPlanEntryResponse,
  MealSlot,
  RecipeResponse,
  SlotSuggestionItem,
} from '@kajet/shared-contracts';

/** The three surfaces `SwapAndSuggestDialog` renders (Slice 5B, issue #73). */
export type SwapAndSuggestMode = 'slot' | 'swap' | 'lighter';

/**
 * One rendered pick row of the slot/swap/lighter lists. Every user-facing string arrives
 * pre-formatted (localized, Parents-Test-gated) so the row stays purely presentational and
 * Simple Mode never leaks kcal values through the view layer.
 */
export interface SuggestionRowModel {
  readonly id: string;
  readonly imageUrl: string | null;
  readonly title: string;
  /** Suffix appended to the title, e.g. the lighter '(1 portion)' self-reduction cue. */
  readonly titleSuffix: string | null;
  /** Localized total time, `null` when the source carries none. */
  readonly timeText: string | null;
  /** Localized per-portion kcal, `null` in Simple Mode or without macro data. */
  readonly kcalText: string | null;
  /** Subtle slot-mode variety cue ('Already today', 'Planned N days ago'). */
  readonly cueText: string | null;
  /** Lighter-mode savings badge ('-X kcal'); `null` hides the badge (Simple Mode). */
  readonly savingsText: string | null;
  /** Sage-green badge styling when the swap brings the day under its kcal goal. */
  readonly fitsDailyGoal: boolean;
  /** Right-side action pill ('Add'/'Swap'); `null` renders no pill. */
  readonly actionLabel: string | null;
}

/** Target-meal option of the lighter-mode retarget `<select>`. */
export interface LighterTargetOption {
  readonly entryId: string;
  readonly label: string;
}

/**
 * Translation and formatting hooks both row view-model builders borrow from the dialog.
 * `kcalText` composes the localized 'N kcal' string; call sites gate it behind `isMacroMode()`
 * so Simple Mode can never leak calorie values.
 */
export interface ViewModelDeps {
  readonly translate: (key: string, params?: Record<string, string | number>) => string;
  readonly isMacroMode: () => boolean;
  readonly timeText: (minutes: number) => string;
  readonly kcalText: (kcal: number) => string;
}

/** Translation and formatting hooks the row view model borrows from the dialog. */
export type RowViewModelDeps = ViewModelDeps;

/**
 * Slot/Swap candidate row builder (Sibling `swap-and-suggest-dialog.rows.ts`): variety cues
 * and kcal strings are gated behind `isMacroMode()` so Simple Mode cannot leak calorie values.
 */
export interface RowViewModel {
  slotRow(item: SlotSuggestionItem): SuggestionRowModel;
  swapRow(recipe: RecipeResponse): SuggestionRowModel;
}

/** Translation and formatting hooks the lighter view model borrows from the dialog. */
export interface LighterViewModelDeps extends ViewModelDeps {
  readonly formatNumber: (value: number) => string;
  readonly slotLabel: (slot: MealSlot) => string;
  readonly entryTitle: (entry: MealPlanEntryResponse) => string;
}

/**
 * Lighter-mode presentation API (Sibling `swap-and-suggest-dialog.lighter.ts`): candidate
 * rows sorted by calorie savings, the callout copy, and the retarget options — every kcal
 * string gated behind `isMacroMode()` so Simple Mode cannot leak calorie values.
 */
export interface LighterViewModel {
  rows(response: LighterSwapResponse | null): readonly SuggestionRowModel[];
  rowId(candidate: LighterSwapCandidate): string;
  kcalLine(response: LighterSwapResponse | null): string | null;
  replacingLabel(slot: MealSlot): string;
  targetOptions(entries: readonly MealPlanEntryResponse[]): readonly LighterTargetOption[];
}
