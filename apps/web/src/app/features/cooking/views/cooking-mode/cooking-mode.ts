import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  parseStepTextSegments,
  scaleStepIngredients,
  type StepMentionIngredientInput,
  type StepTextSegment,
} from '@kajet/nutrition-engine';
import { ZenAlert } from '@ui/alert';
import { ZenButton } from '@ui/button';
import { ZenDrawer } from '@ui/drawer';
import { ZenIcon } from '@ui/icon';
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, ListPlusIcon, XIcon } from '@ui/icon/icons';
import { map } from 'rxjs';

import {
  toScalableIngredients,
  toStepMentionIngredients,
  toStepTimerMinutes,
  UNIT_LABEL_KEYS,
} from '@/features/recipes';

import { AllStepsDrawer } from '../../components/all-steps-drawer/all-steps-drawer';
import { resolveCookingLaunchInputs } from '../../cooking-launch';
import { CookingSessionStore } from '../../store/cooking-session.store';
import type { SheetStepView, StepIngredientRow, StripStepView } from './cooking-mode.types';

/**
 * Distraction-free Cooking Mode rendered outside the app shell (`/cook/:id`).
 * Deliberately macro-free in both Simple and Macro Mode (The Parents Test).
 */
@Component({
  selector: 'app-cooking-mode',
  imports: [AllStepsDrawer, TranslocoPipe, ZenAlert, ZenButton, ZenDrawer, ZenIcon],
  host: { '(window:keydown)': 'onKeydown($event)' },
  templateUrl: './cooking-mode.html',
  styleUrl: './cooking-mode.scss',
})
export default class CookingModeView {
  readonly store = inject(CookingSessionStore);

  protected readonly returnTo = signal('/recipes');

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
      this.store.scaleFactor(),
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
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (this.store.isAllStepsOpen()) {
      if (event.key === 'Escape') {
        this.store.closeAllSteps();
      }
      return;
    }
    if (document.querySelector('dialog[open]')) return;
    if (event.key === 'ArrowLeft') {
      this.store.previous();
    } else if (event.key === 'ArrowRight') {
      this.store.next();
    } else if (event.key === 'Escape') {
      this.exitCooking();
    }
  }

  protected onAllStepsOpenChange(isOpen: boolean): void {
    if (isOpen) {
      this.store.openAllSteps();
    } else {
      this.store.closeAllSteps();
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
    return toStepMentionIngredients(recipe.ingredients, key => this.#transloco.translate(key));
  }

  #buildStepIngredientRows(): readonly StepIngredientRow[] {
    const step = this.store.currentStep();
    const recipe = this.store.recipe();
    if (!step || !recipe) return [];
    const fallbackName = this.#transloco.translate('RECIPES.INGREDIENT_FALLBACK');
    const scaled = scaleStepIngredients(
      { ingredientIds: step.ingredientIds, stepText: step.stepText },
      toScalableIngredients(recipe.ingredients, fallbackName),
      recipe.baseServings,
      this.store.effectivePortions()
    );
    return scaled.map(item => ({
      id: item.id,
      name: item.name,
      quantity: item.scaledQuantity,
      unit: item.unit,
    }));
  }

  #buildSheetStepViews(): readonly SheetStepView[] {
    const mentionInputs = this.#mentionIngredientInputs();
    const scaleFactor = this.store.scaleFactor();
    const fallbackName = this.#transloco.translate('RECIPES.INGREDIENT_FALLBACK');
    const doneIds = this.store.completedStepIds();
    return this.store.steps().map((step, index) => ({
      id: step.id,
      number: index + 1,
      label: step.label,
      timerMinutes: toStepTimerMinutes(step.timerSeconds),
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
}
