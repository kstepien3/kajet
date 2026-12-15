import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { parseStepTextSegments, type StepMentionIngredientInput, type StepTextSegment } from '@kajet/nutrition-engine';
import type { RecipeMicroStep } from '@kajet/shared-contracts';
import { ZenAlert } from '@ui/alert';
import { ZenButton } from '@ui/button';
import { ZenDialogService } from '@ui/dialog';
import { ZenDrawer } from '@ui/drawer';
import { ZenIcon } from '@ui/icon';
import {
  BellRingIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  ListPlusIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  Volume2Icon,
  VolumeXIcon,
  XIcon,
  ZapIcon,
} from '@ui/icon/icons';
import { ZenToastService } from '@ui/toast';
import { map } from 'rxjs';

import { toStepMentionIngredients, UNIT_LABEL_KEYS } from '@/features/recipes';

import { AllStepsDrawer } from '../../components/all-steps-drawer/all-steps-drawer';
import { CookingSessionConfirmDialog } from '../../components/cooking-session-confirm-dialog/cooking-session-confirm-dialog';
import { resolveCookingLaunchInputs, resolveSessionLaunchAction } from '../../cooking-launch';
import { stepLabelOrFallback } from '../../cooking-step-label';
import { formatTimerCountdown } from '../../cooking-timer';
import { AudioCueService } from '../../services/audio-cue.service';
import { CookingSessionStorageService } from '../../services/cooking-session-storage.service';
import { WakeLockService } from '../../services/wake-lock.service';
import { CookingSessionStore } from '../../store/cooking-session.store';
import type {
  SessionConfirmKeys,
  SheetStepView,
  StepIngredientRow,
  StepTimerCardView,
  StripStepView,
  TimerPillView,
} from './cooking-mode.types';
import { buildSheetStepViews, buildStepIngredientRows } from './cooking-mode.view-model';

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

  /** The step rendered in the main card: the active step, or the read-only preview target while gated. */
  protected readonly displayedStep = computed(() =>
    this.store.isPreviewingNext() ? this.store.previewStep() : this.store.currentStep()
  );

  protected readonly previewBadgeText = computed(() => {
    void this.#activeLang();
    const waitNumber = this.store.previewWaitStepNumber();
    return waitNumber === null
      ? this.#transloco.translate('COOKING.PREVIEW_STEP')
      : this.#transloco.translate('COOKING.PREVIEW_WAITING_FOR_STEP', { number: waitNumber });
  });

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
    if (!this.displayedStep() || !this.store.recipe()) return [];
    void this.#activeLang();
    return this.#buildStepIngredientRows(this.displayedStep());
  });

  protected readonly stepSegments = computed<readonly StepTextSegment[]>(() => {
    const step = this.displayedStep();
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
    const recipe = this.store.recipe();
    if (!recipe) return [];
    void this.#activeLang();
    return buildSheetStepViews({
      steps: this.store.steps(),
      recipe,
      scaleFactor: this.store.scaleFactor(),
      doneIds: this.store.completedStepIds(),
      mentionInputs: this.#mentionIngredientInputs(),
      fallbackName: this.#transloco.translate('RECIPES.INGREDIENT_FALLBACK'),
    });
  });

  protected readonly backToStepNumber = computed(() => {
    const index = this.store.returnStepIndex();
    return index === null ? null : index + 1;
  });

  /** Countdown card for the displayed step when it carries `timerSeconds` (prototype timer card). */
  protected readonly stepTimerCard = computed<StepTimerCardView | null>(() => {
    const step = this.displayedStep();
    if (!step?.timerSeconds) return null;
    const timer = this.store.timers()[step.id] ?? null;
    const remaining = timer ? this.store.timerRemainingSeconds(timer) : step.timerSeconds;
    return {
      stepId: step.id,
      countdown: formatTimerCountdown(remaining),
      isRunning: timer?.isRunning ?? false,
      hasStarted: timer !== null,
    };
  });

  /** Sage Background Timer bar pills, ordered by step, with live countdowns. */
  protected readonly timerPills = computed<readonly TimerPillView[]>(() => {
    const entries = Object.values(this.store.timers());
    if (entries.length === 0) return [];
    void this.#activeLang();
    const steps = this.store.steps();
    const orderOf = (stepId: string): number => {
      const index = steps.findIndex(step => step.id === stepId);
      return index < 0 ? Number.MAX_SAFE_INTEGER : index;
    };
    return entries
      .slice()
      .sort((a, b) => orderOf(a.stepId) - orderOf(b.stepId))
      .map(timer => {
        const index = steps.findIndex(step => step.id === timer.stepId);
        const label = stepLabelOrFallback(steps, timer.stepId, number =>
          this.#transloco.translate<string>('RECIPES.STEP_DEFAULT_LABEL', { number })
        );
        return {
          stepId: timer.stepId,
          stepNumber: index + 1,
          label,
          countdown: formatTimerCountdown(this.store.timerRemainingSeconds(timer)),
          isRunning: timer.isRunning,
          isFinished: timer.isFinished,
          isAcknowledged: timer.isAcknowledged,
        };
      });
  });

  protected readonly unitLabelKeys = UNIT_LABEL_KEYS;
  protected readonly bellRingIcon = BellRingIcon;
  protected readonly checkIcon = CheckIcon;
  protected readonly chevronLeftIcon = ChevronLeftIcon;
  protected readonly chevronRightIcon = ChevronRightIcon;
  protected readonly clockIcon = ClockIcon;
  protected readonly listPlusIcon = ListPlusIcon;
  protected readonly pauseIcon = PauseIcon;
  protected readonly playIcon = PlayIcon;
  protected readonly rotateCcwIcon = RotateCcwIcon;
  protected readonly volume2Icon = Volume2Icon;
  protected readonly volumeXIcon = VolumeXIcon;
  protected readonly xIcon = XIcon;
  protected readonly zapIcon = ZapIcon;
  protected readonly wakeLock = inject(WakeLockService);

  readonly #route = inject(ActivatedRoute);
  readonly #router = inject(Router);
  readonly #transloco = inject(TranslocoService);
  readonly #destroyRef = inject(DestroyRef);
  readonly #dialog = inject(ZenDialogService);
  readonly #toast = inject(ZenToastService);
  readonly #audioCue = inject(AudioCueService);
  readonly #sessionStorage = inject(CookingSessionStorageService);
  // Tracked by the computeds that translate strings so they re-run on language change.
  readonly #activeLang = toSignal(this.#transloco.langChanges$, { initialValue: this.#transloco.getActiveLang() });

  // Dialog copy is referenced through variables; `marker()` wraps each key for transloco extraction.
  readonly #discardDialogKeys: SessionConfirmKeys = {
    title: marker('COOKING.DISCARD_TITLE'),
    body: marker('COOKING.DISCARD_BODY'),
    action: marker('COOKING.DISCARD_ACTION'),
  };

  readonly #replaceDialogKeys: SessionConfirmKeys = {
    title: marker('COOKING.REPLACE_TITLE'),
    body: marker('COOKING.REPLACE_BODY'),
    action: marker('COOKING.REPLACE_ACTION'),
  };

  readonly #restartDialogKeys: SessionConfirmKeys = {
    title: marker('COOKING.RESTART_TITLE'),
    body: marker('COOKING.RESTART_BODY'),
    action: marker('COOKING.RESTART_ACTION'),
  };

  constructor() {
    void this.wakeLock.request();
    this.#destroyRef.onDestroy(() => this.wakeLock.release());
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
    if (this.store.isPreviewingNext()) {
      // Preview-gated Step Dependency (#39): ArrowRight is a no-op while previewing;
      // ArrowLeft/Escape close the preview and return to the active step.
      if (event.key === 'ArrowLeft' || event.key === 'Escape') {
        this.store.closePreview();
      }
      return;
    }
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

  protected onToggleTimer(stepId: string): void {
    const timer = this.store.timers()[stepId];
    if (timer?.isRunning) {
      this.store.pauseTimer(stepId);
    } else {
      this.store.startTimer(stepId);
    }
  }

  protected onTimerPillClick(pill: TimerPillView): void {
    this.store.goToStep(pill.stepNumber - 1);
    if (pill.isFinished && !pill.isAcknowledged) {
      this.store.acknowledgeTimer(pill.stepId);
    }
  }

  /** Close/Escape: discards only after confirmation while timers run or await acknowledgement. */
  protected exitCooking(): void {
    if (this.store.hasActiveTimers()) {
      void this.#confirmDiscardAndExit();
      return;
    }
    this.#leaveCooking();
  }

  /** Finish!: the session is done — a farewell toast, then clear it and leave without asking. */
  protected finishCooking(): void {
    this.#toast.show({ message: this.#transloco.translate('COOKING.FINISH_TOAST'), variant: 'success' });
    this.#leaveCooking();
  }

  #mentionIngredientInputs(): StepMentionIngredientInput[] {
    const recipe = this.store.recipe();
    if (!recipe) return [];
    return toStepMentionIngredients(recipe.ingredients, key => this.#transloco.translate(key));
  }

  #buildStepIngredientRows(step: RecipeMicroStep | null): readonly StepIngredientRow[] {
    const recipe = this.store.recipe();
    if (!step || !recipe) return [];
    return buildStepIngredientRows(
      step,
      recipe,
      this.store.effectivePortions(),
      this.#transloco.translate('RECIPES.INGREDIENT_FALLBACK')
    );
  }

  #leaveCooking(): void {
    // On 404 the default returnTo (/recipes/:id) is the missing recipe's own Kartka,
    // so Back falls back to the cookbook instead of landing on another 404.
    const target = this.store.isRecipeMissing() ? '/recipes' : this.returnTo();
    this.store.clearSession();
    void this.#router.navigateByUrl(target);
  }

  async #confirmDiscardAndExit(): Promise<void> {
    const confirmed = await this.#openSessionConfirmDialog(this.#discardDialogKeys);
    if (confirmed) this.#leaveCooking();
  }

  #openSessionConfirmDialog(keys: SessionConfirmKeys): Promise<boolean | undefined> {
    const ref = this.#dialog.open<CookingSessionConfirmDialog, { body: string; confirmLabel: string }, boolean>(
      CookingSessionConfirmDialog,
      {
        header: this.#transloco.translate(keys.title),
        closeLabel: this.#transloco.translate('COMMON.CLOSE'),
        size: 'sm',
        data: {
          body: this.#transloco.translate(keys.body),
          confirmLabel: this.#transloco.translate(keys.action),
        },
      }
    );
    return ref.closed;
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
        this.#launchSession(id, inputs.cookPortions);
      });
  }

  #launchSession(recipeId: string, launchPortions: number | null): void {
    const stored = this.#sessionStorage.read();
    const action = resolveSessionLaunchAction(stored, recipeId, launchPortions);

    switch (action) {
      case 'resume':
        this.store.startSession({ recipeId, cookPortions: launchPortions, mode: 'resume' });
        return;
      case 'fresh':
        this.store.startSession({ recipeId, cookPortions: launchPortions, mode: 'fresh' });
        return;
      case 'confirm-replace':
        void this.#confirmLaunch(recipeId, launchPortions, 'replace');
        return;
      case 'confirm-restart':
        void this.#confirmLaunch(recipeId, launchPortions, 'restart');
        return;
    }
  }

  async #confirmLaunch(recipeId: string, launchPortions: number | null, kind: 'replace' | 'restart'): Promise<void> {
    const confirmed = await this.#openSessionConfirmDialog(
      kind === 'replace' ? this.#replaceDialogKeys : this.#restartDialogKeys
    );
    if (confirmed) {
      this.#audioCue.unlock();
      this.store.startSession({ recipeId, cookPortions: launchPortions, mode: 'fresh' });
      return;
    }
    // Cancelled: keep the stored session untouched — a restart launch resumes it with its own
    // portions (`null` keeps the stored ones), a replace launch steps aside.
    if (kind === 'restart') {
      this.store.startSession({ recipeId, cookPortions: null, mode: 'resume' });
    } else {
      void this.#router.navigateByUrl(this.returnTo());
    }
  }
}
