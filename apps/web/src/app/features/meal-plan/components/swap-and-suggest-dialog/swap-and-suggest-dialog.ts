import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import type {
  LighterSwapResponse,
  MealPlanEntryResponse,
  MealSlot,
  RecipeResponse,
  SlotSuggestionItem,
} from '@kajet/shared-contracts';
import { createMeasureFormatter, injectActiveLocale, MEAL_SLOT_META } from '@shared/components';
import { ZenButton } from '@ui/button';
import { ZEN_DIALOG_REF, type ZenDialogRef } from '@ui/dialog';
import { ZenIcon } from '@ui/icon';
import { RefreshCwIcon } from '@ui/icon/icons';
import { ZenToastService } from '@ui/toast';

import { AuthStore } from '@/core/auth';
import { RecipesApiService } from '@/features/recipes';

import { MealPlansApiService } from '../../services/meal-plans-api.service';
import { MealPlanStore } from '../../store/meal-plan.store';
import { ReplacingEntryCallout } from './replacing-entry-callout';
import { SuggestionRow } from './suggestion-row';
import { createLighterViewModel } from './swap-and-suggest-dialog.lighter';
import { createRowViewModel } from './swap-and-suggest-dialog.rows';
import type {
  LighterTargetOption,
  LighterViewModel,
  RowViewModel,
  SuggestionRowModel,
  SwapAndSuggestMode,
} from './swap-and-suggest-dialog.types';

/**
 * Smart Suggestions dialog (Slice 5B, issue #73) in three modes: `'slot'` ranks Slot
 * Suggestions for one empty Meal Slot (seeded `Shuffle`), `'swap'` offers owned Recipe
 * alternatives for a replaced entry, and `'lighter'` lists strictly lower-kcal Lighter Swap
 * candidates with a retargetable `<select>`. The Parents Test holds throughout: Simple Mode
 * receives `null` for every kcal/savings string, so no calorie value can leak into the view.
 */
@Component({
  selector: 'app-swap-and-suggest-dialog',
  imports: [TranslocoPipe, ZenButton, ZenIcon, ReplacingEntryCallout, SuggestionRow],
  templateUrl: './swap-and-suggest-dialog.html',
  styleUrl: './swap-and-suggest-dialog.scss',
})
export class SwapAndSuggestDialog {
  readonly mode = input.required<SwapAndSuggestMode>();
  /** The `YYYY-MM-DD` day the dialog works on. */
  readonly planDate = input.required<string>();
  /** The Meal Slot suggested for, in `'slot'` mode. */
  readonly slot = input<MealSlot | null>(null);
  /** The replaced entry, in `'swap'`/`'lighter'` mode. */
  readonly entryId = input<string | null>(null);

  protected readonly isLoading = signal(true);
  /** Deterministic re-rank seed; `Shuffle` increments it to re-fetch Slot Suggestions. */
  protected readonly seed = signal(0);
  /** Lighter-mode retarget state, seeded from the `entryId` input. */
  protected readonly activeEntryId = signal<string | null>(null);
  protected readonly slotItems = signal<readonly SlotSuggestionItem[]>([]);
  protected readonly ownedRecipes = signal<readonly RecipeResponse[]>([]);
  protected readonly lighterSwaps = signal<LighterSwapResponse | null>(null);

  protected readonly isMacroMode = computed(() => this.#authStore.isMacroMode());
  protected readonly shuffleIcon = RefreshCwIcon;
  protected readonly locale = injectActiveLocale();
  protected readonly fmt = computed(() => createMeasureFormatter(this.locale()));

  protected readonly slotRows = computed<readonly SuggestionRowModel[]>(() =>
    this.mode() === 'slot' ? this.slotItems().map(item => this.#rowViewModel().slotRow(item)) : []
  );

  protected readonly swapRows = computed<readonly SuggestionRowModel[]>(() => {
    const entry = this.#targetEntry();
    if (!entry) return [];
    // Owned alternatives with the slot-prioritized ranking: Recipes whose `defaultSlots`
    // include the replaced entry's slot come first; the current Recipe is excluded on
    // Recipe entries (a Compound Meal has nothing to exclude).
    const alternatives = this.ownedRecipes().filter(recipe => recipe.id !== entry.recipeId);
    const slot = entry.slot;
    const slotMatches = alternatives.filter(recipe => recipe.defaultSlots.includes(slot));
    const others = alternatives.filter(recipe => !recipe.defaultSlots.includes(slot));
    return [...slotMatches, ...others].map(recipe => this.#rowViewModel().swapRow(recipe));
  });

  protected readonly lighterRows = computed<readonly SuggestionRowModel[]>(() =>
    this.#lighterViewModel().rows(this.lighterSwaps())
  );

  protected readonly candidateRows = computed<readonly SuggestionRowModel[]>(() => {
    if (this.mode() === 'slot') return this.slotRows();
    if (this.mode() === 'swap') return this.swapRows();
    return this.lighterRows();
  });

  protected readonly calloutVisible = computed(() =>
    this.mode() === 'swap' ? this.#targetEntry() !== null : this.mode() === 'lighter' && this.lighterSwaps() !== null
  );

  protected readonly calloutLabel = computed(() => {
    if (this.mode() === 'swap') {
      const entry = this.#targetEntry();
      return entry ? this.#replacingLabel(entry.slot) : '';
    }
    const swaps = this.lighterSwaps();
    return swaps ? this.#lighterViewModel().replacingLabel(swaps.targetSlot) : '';
  });

  protected readonly calloutTitle = computed(() => {
    if (this.mode() === 'swap') {
      const entry = this.#targetEntry();
      return entry ? this.#entryTitle(entry) : '';
    }
    return this.lighterSwaps()?.targetTitle ?? '';
  });

  protected readonly calloutImageUrl = computed(() => {
    const recipeId = this.mode() === 'lighter' ? this.lighterSwaps()?.targetRecipeId : this.#targetEntry()?.recipeId;
    return this.ownedRecipes().find(recipe => recipe.id === recipeId)?.imageUrl ?? null;
  });

  protected readonly calloutKcalLine = computed(() => {
    if (this.mode() === 'lighter') return this.#lighterViewModel().kcalLine(this.lighterSwaps());
    if (!this.isMacroMode() || this.mode() !== 'swap') return null;
    const kcal = this.#targetEntry()?.computedMacros?.kcal;
    if (kcal === null || kcal === undefined) return null;
    return this.#transloco.translate(this.#dialogMessages.currently, { kcal: this.fmt()(kcal) });
  });

  /** Retarget options belong to Lighter mode only; the Swap callout shows no `<select>`. */
  protected readonly lighterTargets = computed<readonly LighterTargetOption[]>(() =>
    this.mode() === 'lighter'
      ? this.#lighterViewModel().targetOptions(this.#mealPlanStore.dayEntries(this.planDate()))
      : []
  );

  protected readonly emptyStateText = computed<string | null>(() => {
    if (this.mode() === 'slot') {
      return this.slotRows().length === 0 ? this.#transloco.translate('MEAL_PLAN.NO_RECIPES') : null;
    }
    if (this.mode() === 'swap') {
      return this.swapRows().length === 0 ? this.#transloco.translate('MEAL_PLAN.NO_RECIPES') : null;
    }
    const swaps = this.lighterSwaps();
    if (swaps !== null && swaps.candidates.length === 0) {
      return this.#transloco.translate('MEAL_PLAN.LIGHTER_EMPTY');
    }
    return null;
  });

  readonly #dialogRef = inject<ZenDialogRef<void>>(ZEN_DIALOG_REF);
  readonly #mealPlanStore = inject(MealPlanStore);
  readonly #mealPlansApi = inject(MealPlansApiService);
  readonly #recipesApi = inject(RecipesApiService);
  readonly #authStore = inject(AuthStore);
  readonly #toast = inject(ZenToastService);
  readonly #transloco = inject(TranslocoService);

  /** Cap for one Slot Suggestion fetch; matches the API's default `limit`. */
  readonly #slotSuggestionLimit = 10;

  /**
   * Translated strings assembled in TypeScript (callout copy). `marker` keeps them visible to
   * the i18n key manager, which cannot scan `translate()` literals alone.
   */
  readonly #dialogMessages = {
    currently: marker('MEAL_PLAN.CURRENTLY_KCAL'),
    replacing: marker('MEAL_PLAN.REPLACING_LABEL'),
  } as const;

  readonly #errorMessages = {
    recipeLoadFailed: marker('ERRORS.RECIPE_LOAD_FAILED'),
  };

  /**
   * Memoized so every computed row evaluation reuses one factory closure set (the builders are
   * pure; only the hooks they borrow from the dialog change when signals do).
   */
  readonly #lighterViewModel = computed<LighterViewModel>(() =>
    createLighterViewModel({
      translate: (key, params) => this.#transloco.translate(key, params),
      isMacroMode: () => this.isMacroMode(),
      formatNumber: value => this.fmt()(value),
      timeText: minutes => this.#timeText(minutes),
      kcalText: kcal => this.#kcalText(kcal),
      slotLabel: slot => this.#transloco.translate(MEAL_SLOT_META[slot].labelKey),
      entryTitle: entry => this.#entryTitle(entry),
    })
  );

  readonly #rowViewModel = computed<RowViewModel>(() =>
    createRowViewModel({
      translate: (key, params) => this.#transloco.translate(key, params),
      isMacroMode: () => this.isMacroMode(),
      timeText: minutes => this.#timeText(minutes),
      kcalText: kcal => this.#kcalText(kcal),
    })
  );

  constructor() {
    /**
     * Inputs land via `options.inputs` after the constructor, so every fetch is driven by an
     * input-reading effect (lifecycle hooks are banned by lint).
     */
    effect(() => this.#fetchSlotSuggestions());
    effect(() => {
      const mode = this.mode();
      if (mode === 'swap' || mode === 'lighter') this.#loadOwnedRecipes();
    });
    // Created before the fetch effect so `activeEntryId` is seeded on the first flush.
    effect(() => this.#seedActiveEntryId());
    effect(() => this.#fetchLighterSwaps());
  }

  /** Re-ranks the Slot Suggestions with a fresh deterministic seed. */
  protected shuffle(): void {
    this.seed.update(current => current + 1);
  }

  /** Retargets the lighter swap to another qualifying entry without closing the dialog. */
  protected retargetLighter(entryId: string): void {
    this.activeEntryId.set(entryId);
  }

  /** Routes the picked suggestion by mode: Slot Suggestion, Swap, or Lighter Swap pick. */
  protected pickCandidate(rowId: string): void {
    if (this.mode() === 'slot') this.#pickSlotSuggestion(rowId);
    else if (this.mode() === 'swap') this.#pickSwapCandidate(rowId);
    else if (this.mode() === 'lighter') this.#pickLighterCandidate(rowId);
  }

  #fetchSlotSuggestions(): void {
    if (this.mode() !== 'slot') return;
    const slot = this.slot();
    if (!slot) {
      this.isLoading.set(false);
      return;
    }
    const date = this.planDate();
    const currentSeed = this.seed();
    this.isLoading.set(true);
    this.#mealPlansApi
      .getSlotSuggestions({ date, slot, limit: this.#slotSuggestionLimit, seed: currentSeed })
      .subscribe({
        next: response => {
          if (this.seed() !== currentSeed) return; // a newer Shuffle superseded this response
          this.slotItems.set(response.items);
          this.isLoading.set(false);
        },
        error: () => {
          if (this.seed() !== currentSeed) return;
          this.slotItems.set([]);
          this.isLoading.set(false);
        },
      });
  }

  #loadOwnedRecipes(): void {
    // In swap mode the owned-recipe pool IS the candidate list, so it owns the loading state;
    // in lighter mode the loading state belongs to the Lighter Swap fetch.
    const isSwap = this.mode() === 'swap';
    if (isSwap) this.isLoading.set(true);
    this.#recipesApi.list({}).subscribe({
      next: recipes => {
        this.ownedRecipes.set(recipes);
        if (isSwap) this.isLoading.set(false);
      },
      error: () => {
        this.ownedRecipes.set([]);
        if (isSwap) this.isLoading.set(false);
      },
    });
  }

  #seedActiveEntryId(): void {
    if (this.mode() !== 'lighter') return;
    const id = this.entryId();
    if (id) this.activeEntryId.set(id);
  }

  #fetchLighterSwaps(): void {
    if (this.mode() !== 'lighter') return;
    // `activeEntryId` is seeded by an earlier effect, but fall back to the input so the first
    // flush never depends on effect-run order.
    const id = this.activeEntryId() ?? this.entryId();
    if (!id) {
      this.isLoading.set(false);
      return;
    }
    this.isLoading.set(true);
    this.#mealPlansApi.getLighterSwaps(id).subscribe({
      next: response => {
        if ((this.activeEntryId() ?? this.entryId()) !== id) return; // a newer retarget superseded this response
        this.lighterSwaps.set(response);
        this.isLoading.set(false);
      },
      error: () => {
        if ((this.activeEntryId() ?? this.entryId()) !== id) return;
        this.lighterSwaps.set(null);
        this.isLoading.set(false);
      },
    });
  }

  #targetEntry(): MealPlanEntryResponse | null {
    const id = this.entryId();
    if (!id) return null;
    return this.#mealPlanStore.entries().find(entry => entry.id === id) ?? null;
  }

  #entryTitle(entry: MealPlanEntryResponse): string {
    if (entry.recipeId !== null) {
      const recipe = this.ownedRecipes().find(candidate => candidate.id === entry.recipeId);
      return recipe?.title ?? entry.customLabel ?? '';
    }
    return entry.customLabel ?? '';
  }

  #replacingLabel(slot: MealSlot): string {
    const slotLabel = this.#transloco.translate(MEAL_SLOT_META[slot].labelKey);
    return this.#transloco.translate(this.#dialogMessages.replacing, { slot: slotLabel });
  }

  #pickSwapCandidate(rowId: string): void {
    const entry = this.#targetEntry();
    const recipe = this.ownedRecipes().find(candidate => candidate.id === rowId);
    if (!entry || !recipe) return;
    this.#mealPlanStore.swapEntry({
      id: entry.id,
      recipeId: recipe.id,
      title: recipe.title,
      onSuccess: () => this.#dialogRef.close(),
    });
  }

  #pickLighterCandidate(rowId: string): void {
    const swaps = this.lighterSwaps();
    const entryId = this.activeEntryId() ?? this.entryId();
    if (!swaps || !entryId) return;
    const viewModel = this.#lighterViewModel();
    const candidate = swaps.candidates.find(item => viewModel.rowId(item) === rowId);
    if (!candidate) return;
    if (candidate.kind === 'self_reduction') {
      // Reset to exactly one portion of the same Recipe. `resetEatToPortion` cancels any pending
      // stepper PATCH first (the swap contract) and surfaces PATCH failures as a rollback toast,
      // so the dialog can close optimistically.
      this.#mealPlanStore.resetEatToPortion(entryId);
      this.#dialogRef.close();
      return;
    }
    this.#mealPlanStore.swapEntry({
      id: entryId,
      recipeId: candidate.recipeId,
      title: candidate.title,
      onSuccess: () => this.#dialogRef.close(),
    });
  }

  /** Resolves the picked suggestion to a full Recipe, then adds it via the store. */
  #pickSlotSuggestion(rowId: string): void {
    const slot = this.slot();
    if (!slot) return;
    this.#recipesApi.getById(rowId).subscribe({
      next: recipe => {
        this.#mealPlanStore.addRecipeMeal({
          planDate: this.planDate(),
          slot,
          recipe,
          onSuccess: () => this.#dialogRef.close(),
        });
      },
      error: () => this.#toast.error(this.#transloco.translate(this.#errorMessages.recipeLoadFailed)),
    });
  }

  #timeText(minutes: number): string {
    return this.#transloco.translate('RECIPES.TOTAL_TIME_SHORT', { min: minutes });
  }

  #kcalText(kcal: number): string {
    return `${this.fmt()(kcal)} ${this.#transloco.translate('MACROS.KCAL_UNIT')}`;
  }
}
