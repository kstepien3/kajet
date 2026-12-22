import type { MacroTotals } from '@kajet/nutrition-engine';
import type {
  CompoundMealComponent,
  EatUnit,
  MacroProfile,
  MealPlanEntryResponse,
  MealSlot,
  RecipeResponse,
  RepeatDayMode,
  UpdateMealPlanEntryInput,
} from '@kajet/shared-contracts';

export interface MealPlanState {
  /** Monday `YYYY-MM-DD` of the loaded ISO week, or `null` before the first successful load. */
  weekStart: string | null;
  entries: readonly MealPlanEntryResponse[];
  isLoading: boolean;
  /** Translated-error i18n key for the last week-load failure; `null` when healthy. */
  error: string | null;
  /** The Planner's selected day (`YYYY-MM-DD`), synced by the view for the docked MacroFooter. */
  selectedDate: string | null;
}

/**
 * Per-entry optimistic PATCH queue slot: the latest coalesced payload plus the trailing
 * debounce timer. `inFlight` guards against overlapping requests for the same entry.
 */
export interface PendingEntryPatch {
  payload: UpdateMealPlanEntryInput;
  timer: ReturnType<typeof setTimeout> | null;
  inFlight: boolean;
}

/** Primitives `createEntryPatchMachine` exposes to the store's mutations. */
export interface EntryPatchMachine {
  syncServerSnapshot: (list: readonly MealPlanEntryResponse[]) => void;
  /** Records `entry` as the latest confirmed server state (the rollback target) for its id. */
  confirmServer: (entry: MealPlanEntryResponse) => void;
  /** Drops the confirmed server snapshot for an id (e.g. once its entry is removed). */
  dropServer: (id: string) => void;
  /** Restores the entry to its last confirmed server snapshot, when one exists. */
  rollbackToServer: (id: string) => void;
  cancelPending: (id: string) => void;
  queueOptimisticPatch: (id: string, next: MealPlanEntryResponse, payload: UpdateMealPlanEntryInput) => void;
}

/** Parameters of the store's `addRecipeMeal` action. */
export interface MealPlanAddRecipeParams {
  planDate: string;
  slot: MealSlot;
  recipe: RecipeResponse;
  onSuccess?: (entry: MealPlanEntryResponse) => void;
}

/** Parameters of the store's `addCompoundMeal` action. */
export interface MealPlanAddCompoundParams {
  planDate: string;
  slot: MealSlot;
  components: readonly CompoundMealComponent[];
  /** Meal title; the builder derives a default from component labels when blank. */
  customLabel?: string;
  onSuccess?: (entry: MealPlanEntryResponse) => void;
}

/** Parameters of the store's `addQuickMeal` action (Quick Kcal manual entry or 1-tap product log). */
export interface MealPlanAddQuickParams {
  planDate: string;
  slot: MealSlot;
  /** Snapshotted per-serving macros; quick entries never scale by portions. */
  quickMacros: MacroProfile;
  /** Entry title; doubles as the saved Product name when `saveQuickAsProduct` is set. */
  customLabel?: string;
  /** Atomically creates a personal Product from `quickMacros` + `customLabel` server-side. */
  saveQuickAsProduct?: boolean;
  onSuccess?: (entry: MealPlanEntryResponse) => void;
}

/** Parameters of the store's `updateCompoundMeal` action. */
export interface MealPlanUpdateCompoundParams {
  id: string;
  components: readonly CompoundMealComponent[];
  customLabel?: string;
  onSuccess?: (entry: MealPlanEntryResponse) => void;
}

/** Parameters of the store's `repeatDay` action. */
export interface MealPlanRepeatDayParams {
  sourceDate: string;
  targetDate: string;
  mode: RepeatDayMode;
  onSuccess?: () => void;
}

/** Parameters of the store's `swapEntry` action (Swap & Lighter Swap recipe picks). */
export interface MealPlanSwapEntryParams {
  id: string;
  /** The Recipe the entry swaps to. */
  recipeId: string;
  /** The new Recipe's title, shown in the success toast. */
  title: string;
  onSuccess?: (entry: MealPlanEntryResponse) => void;
}

/**
 * Signal-accessor view of the state the method factories read and mutate (the MealPlanStore
 * itself satisfies it), so every factory takes narrow, typed deps instead of the store.
 */
export interface MealPlanMethodSources {
  patch: (partial: Partial<MealPlanState>) => void;
  entries: () => readonly MealPlanEntryResponse[];
  entriesByDate: () => Record<string, readonly MealPlanEntryResponse[]>;
  weekStart: () => string | null;
}

/** The store's full `withMethods` surface, assembled from the factories in `meal-plan.store.methods`. */
export interface MealPlanMethods {
  loadWeek: (weekStart: string) => void;
  dayEntries: (date: string) => readonly MealPlanEntryResponse[];
  dayMacros: (date: string, recipesById: Readonly<Record<string, RecipeResponse>>) => MacroTotals;
  addRecipeMeal: (params: MealPlanAddRecipeParams) => void;
  addCompoundMeal: (params: MealPlanAddCompoundParams) => void;
  addQuickMeal: (params: MealPlanAddQuickParams) => void;
  updateCompoundMeal: (params: MealPlanUpdateCompoundParams) => void;
  swapEntry: (params: MealPlanSwapEntryParams) => void;
  /**
   * Resets an entry to exactly one `portion` of Eat Portions (the Lighter Swap self-reduction
   * pick): cancels any pending stepper PATCH first, PATCHes immediately, and rolls back with a
   * toast on failure — the same contract as `swapEntry`.
   */
  resetEatToPortion: (id: string) => void;
  updateQuickMacros: (
    id: string,
    quickMacros: MacroProfile,
    onSuccess?: (entry: MealPlanEntryResponse) => void
  ) => void;
  stepComponentGrams: (id: string, componentId: string, direction: 1 | -1) => void;
  removeEntry: (id: string) => void;
  toggleEatingOut: (id: string, eatingOut: boolean) => void;
  stepCookPortions: (id: string, direction: 1 | -1) => void;
  stepEatPortions: (id: string, direction: 1 | -1) => void;
  setEatUnit: (id: string, eatUnit: EatUnit, eatPortions: number) => void;
  repeatDay: (params: MealPlanRepeatDayParams) => void;
  setSelectedDate: (date: string) => void;
}
