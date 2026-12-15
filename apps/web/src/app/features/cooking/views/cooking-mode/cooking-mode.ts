import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  parseStepTextSegments,
  type ScalableIngredient,
  scaleStepIngredients,
  type StepMentionIngredientInput,
  type StepTextSegment,
} from '@kajet/nutrition-engine';
import type { RecipeIngredient } from '@kajet/shared-contracts';
import { ZenAlert } from '@ui/alert';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, ClockIcon, ListPlusIcon, XIcon } from '@ui/icon/icons';
import { map } from 'rxjs';

import { UNIT_LABEL_KEYS } from '@/features/recipes';

import { resolveCookingLaunchInputs } from '../../cooking-launch';
import { CookingSessionStore } from '../../store/cooking-session.store';
import type { SheetStepView, StepIngredientRow, StripStepView } from './cooking-mode.types';

/**
 * Distraction-free Cooking Mode rendered outside the app shell (`/cook/:id`).
 * Deliberately macro-free in both Simple and Macro Mode (The Parents Test).
 */
@Component({
  selector: 'app-cooking-mode',
  imports: [TranslocoPipe, ZenAlert, ZenButton, ZenIcon],
  host: { '(window:keydown)': 'onKeydown($event)' },
  templateUrl: './cooking-mode.html',
  styleUrl: './cooking-mode.scss',
})
export default class CookingModeView {
  readonly store = inject(CookingSessionStore);

  protected readonly returnTo = signal('/recipes');
  protected readonly sheetElement = viewChild<ElementRef<HTMLDialogElement>>('sheetElement');

  protected readonly headerTitle = computed(() => {
    const step = this.store.currentStep();
    if (!step) return '';
    void this.#activeLang();
    const counter = this.#transloco.translate('COOKING.STEP_COUNTER', {
      current: this.store.currentStepIndex() + 1,
      total: this.store.totalSteps(),
    });
    return step.label ? `${counter}: ${step.label}` : counter;
  });

  protected readonly stepIngredientRows = computed<readonly StepIngredientRow[]>(() => {
    if (!this.store.currentStep() || !this.store.recipe()) return [];
    void this.#activeLang();
    return this.#buildStepIngredientRows();
  });

  protected readonly stepSegments = computed<readonly StepTextSegment[]>(() => {
    const step = this.store.currentStep();
    const recipe = this.store.recipe();
    if (!step || !recipe) return [];
    void this.#activeLang();
    return parseStepTextSegments(
      step.stepText,
      this.#mentionIngredientInputs(),
      this.#scaleFactor(),
      this.#transloco.translate('RECIPES.INGREDIENT_FALLBACK')
    );
  });

  protected readonly stripSteps = computed<readonly StripStepView[]>(() => {
    const currentIndex = this.store.currentStepIndex();
    const doneIds = this.store.completedStepIds();
    return this.store.steps().map((step, index) => ({
      id: step.id,
      number: index + 1,
      isDone: doneIds.includes(step.id),
      isCurrent: index === currentIndex,
    }));
  });

  protected readonly sheetSteps = computed<readonly SheetStepView[]>(() => {
    if (!this.store.recipe()) return [];
    void this.#activeLang();
    return this.#buildSheetStepViews();
  });

  protected readonly backToStepNumber = computed(() => {
    const index = this.store.returnStepIndex();
    return index === null ? null : index + 1;
  });

  protected readonly unitLabelKeys = UNIT_LABEL_KEYS;
  protected readonly checkIcon = CheckIcon;
  protected readonly chevronLeftIcon = ChevronLeftIcon;
  protected readonly chevronRightIcon = ChevronRightIcon;
  protected readonly clockIcon = ClockIcon;
  protected readonly listPlusIcon = ListPlusIcon;
  protected readonly xIcon = XIcon;

  readonly #route = inject(ActivatedRoute);
  readonly #router = inject(Router);
  readonly #transloco = inject(TranslocoService);
  readonly #destroyRef = inject(DestroyRef);
  // Tracked by the computeds that translate strings so they re-run on language change.
  readonly #activeLang = toSignal(this.#transloco.langChanges$, { initialValue: this.#transloco.getActiveLang() });

  constructor() {
    this.#watchRouteParam();
    this.#watchSheetOpen();
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (this.store.isAllStepsOpen()) {
      if (event.key === 'Escape') {
        this.store.closeAllSteps();
      }
      return;
    }
    // Escape stays inert with no dialog open: exiting is the Close button's explicit
    // job, so a stray keypress never strands the cook's place.
    if (event.key === 'ArrowLeft') {
      this.store.previous();
    } else if (event.key === 'ArrowRight') {
      this.store.next();
    }
  }

  protected exitCooking(): void {
    // On 404 the default returnTo (/recipes/:id) is the missing recipe's own Kartka,
    // so Back falls back to the cookbook instead of landing on another 404.
    const target = this.store.isRecipeMissing() ? '/recipes' : this.returnTo();
    void this.#router.navigateByUrl(target);
  }

  #mentionIngredientInputs(): StepMentionIngredientInput[] {
    const recipe = this.store.recipe();
    if (!recipe) return [];
    return recipe.ingredients.map(ingredient => ({
      id: ingredient.id,
      name: this.#ingredientDisplayName(ingredient),
      unit: ingredient.unit,
      unitLabel: this.#transloco.translate(UNIT_LABEL_KEYS[ingredient.unit]),
    }));
  }

  #ingredientDisplayName(ingredient: RecipeIngredient): string {
    return ingredient.customName ?? ingredient.productId ?? this.#transloco.translate('RECIPES.INGREDIENT_FALLBACK');
  }

  #scaleFactor(): number {
    const recipe = this.store.recipe();
    if (!recipe || recipe.baseServings <= 0) return 1;
    return (this.store.cookPortions() ?? recipe.baseServings) / recipe.baseServings;
  }

  #buildStepIngredientRows(): readonly StepIngredientRow[] {
    const step = this.store.currentStep();
    const recipe = this.store.recipe();
    if (!step || !recipe) return [];
    const scaled = scaleStepIngredients(
      { ingredientIds: step.ingredientIds, stepText: step.stepText },
      this.#engineIngredientInputs(),
      recipe.baseServings,
      this.store.cookPortions() ?? recipe.baseServings
    );
    return scaled.map(item => ({
      id: item.id,
      name: item.name,
      quantity: item.scaledQuantity,
      unit: item.unit,
    }));
  }

  #engineIngredientInputs(): ScalableIngredient[] {
    const recipe = this.store.recipe();
    if (!recipe) return [];
    return recipe.ingredients.map(ingredient => ({
      id: ingredient.id,
      productId: ingredient.productId,
      name: this.#ingredientDisplayName(ingredient),
      quantity: ingredient.quantity,
      unit: ingredient.unit,
      aisle: ingredient.aisle,
      optional: ingredient.optional,
    }));
  }

  #buildSheetStepViews(): readonly SheetStepView[] {
    const mentionInputs = this.#mentionIngredientInputs();
    const scaleFactor = this.#scaleFactor();
    const fallbackName = this.#transloco.translate('RECIPES.INGREDIENT_FALLBACK');
    const doneIds = this.store.completedStepIds();
    return this.store.steps().map((step, index) => ({
      id: step.id,
      number: index + 1,
      label: step.label,
      timerMinutes: step.timerSeconds !== undefined ? Math.max(1, Math.round(step.timerSeconds / 60)) : null,
      isDone: doneIds.includes(step.id),
      segments: parseStepTextSegments(step.stepText, mentionInputs, scaleFactor, fallbackName),
    }));
  }

  #watchRouteParam(): void {
    this.#route.paramMap
      .pipe(
        map(params => params.get('id')),
        takeUntilDestroyed(this.#destroyRef)
      )
      .subscribe(id => {
        if (!id) return;
        const rawState: unknown = history.state;
        const inputs = resolveCookingLaunchInputs(rawState, id);
        this.returnTo.set(inputs.returnTo);
        this.store.startSession({ recipeId: id, cookPortions: inputs.cookPortions });
      });
  }

  // Backdrop clicks land on the `<dialog>` element itself; the listener is
  // attached programmatically (like `ZenDialog`'s host binding) so the modal
  // template stays free of interactive-handler a11y violations.
  readonly #sheetBackdropHandler = (event: Event): void => {
    const dialog = this.sheetElement()?.nativeElement;
    if (dialog && event.target === dialog) {
      this.store.closeAllSteps();
    }
  };

  #watchSheetOpen(): void {
    // A native modal `<dialog>` (same guarded pattern as `ZenDialog`) provides the
    // sheet's focus trap, inert background, and focus restoration for free.
    effect(() => {
      const isSheetOpen = this.store.isAllStepsOpen();
      const dialog = this.sheetElement()?.nativeElement;
      if (!dialog) return;
      untracked(() => {
        if (isSheetOpen && !dialog.open) {
          dialog.addEventListener('click', this.#sheetBackdropHandler);
          if (typeof dialog.showModal === 'function') {
            dialog.showModal();
          } else {
            dialog.setAttribute('open', '');
          }
        } else if (!isSheetOpen && dialog.open) {
          dialog.removeEventListener('click', this.#sheetBackdropHandler);
          if (typeof dialog.close === 'function') {
            dialog.close();
          } else {
            dialog.removeAttribute('open');
          }
        }
      });
    });

    this.#destroyRef.onDestroy(() => {
      this.sheetElement()?.nativeElement.removeEventListener('click', this.#sheetBackdropHandler);
    });
  }
}
