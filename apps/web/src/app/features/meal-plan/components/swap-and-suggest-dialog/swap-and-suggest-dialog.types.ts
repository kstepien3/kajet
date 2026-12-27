import type {
  LighterSwapCandidate,
  LighterSwapResponse,
  MealPlanEntryResponse,
  MealSlot,
  RecipeResponse,
  SlotSuggestionItem,
} from '@kajet/shared-contracts';

export type SwapAndSuggestMode = 'slot' | 'swap' | 'lighter';

export interface SuggestionRowModel {
  readonly id: string;
  readonly imageUrl: string | null;
  readonly title: string;
  readonly titleSuffix: string | null;
  readonly timeText: string | null;
  readonly kcalText: string | null;
  readonly cueText: string | null;
  readonly savingsText: string | null;
  readonly fitsDailyGoal: boolean;
  readonly actionLabel: string | null;
}

export interface LighterTargetOption {
  readonly entryId: string;
  readonly label: string;
}

export interface ViewModelDeps {
  readonly translate: (key: string, params?: Record<string, string | number>) => string;
  readonly isMacroMode: () => boolean;
  readonly timeText: (minutes: number) => string;
  readonly kcalText: (kcal: number) => string;
}

export interface RowViewModel {
  slotRow(item: SlotSuggestionItem): SuggestionRowModel;
  swapRow(recipe: RecipeResponse): SuggestionRowModel;
}

export interface LighterViewModelDeps extends ViewModelDeps {
  readonly formatNumber: (value: number) => string;
  readonly slotLabel: (slot: MealSlot) => string;
  readonly entryTitle: (entry: MealPlanEntryResponse) => string;
}

export interface LighterViewModel {
  rows(response: LighterSwapResponse | null): readonly SuggestionRowModel[];
  rowId(candidate: LighterSwapCandidate): string;
  kcalLine(response: LighterSwapResponse | null): string | null;
  replacingLabel(slot: MealSlot): string;
  targetOptions(entries: readonly MealPlanEntryResponse[]): readonly LighterTargetOption[];
}
