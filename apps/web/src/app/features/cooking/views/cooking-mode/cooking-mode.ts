import { Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { parseStepTextSegments, type StepMentionIngredientInput, type StepTextSegment } from '@kajet/nutrition-engine';
import type { RecipeMicroStep } from '@kajet/shared-contracts';
import { ZenAlert } from '@ui/alert';
import { ZenButton } from '@ui/button';
import { ZenDialogService } from '@ui/dialog';
import { ZenIcon } from '@ui/icon';
import {
  AlertTriangleIcon,
  BellRingIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ListPlusIcon,
  PauseIcon,
  PencilIcon,
  PlayIcon,
  RotateCcwIcon,
  StickyNoteIcon,
  Volume2Icon,
  VolumeXIcon,
  XIcon,
  ZapIcon,
} from '@ui/icon/icons';
import { ZenInput } from '@ui/input';
import { ZenToastService } from '@ui/toast';
import { map } from 'rxjs';

import { NavigationHistoryService } from '@/core';
import { toStepMentionIngredients, UNIT_LABEL_KEYS } from '@/features/recipes';

import { AllStepsDialog } from '../../components/all-steps-dialog/all-steps-dialog';
import { CookingNotesDialog } from '../../components/cooking-notes-dialog/cooking-notes-dialog';
import { resolveCookingLaunchInputs } from '../../cooking-launch';
import type { StepDependencyGate } from '../../cooking-session.types';
import { distinctStepLabel, distinctStepLabelFor } from '../../cooking-step-label';
import { timerEditFields, timerEditTotalSeconds } from '../../cooking-timer';
import { WakeLockService } from '../../services/wake-lock.service';
import { CookingSessionStore } from '../../store/cooking-session.store';
import type {
  DependencyBannerView,
  SheetStepView,
  StepIngredientRow,
  StepTimerCardView,
  TimerPillView,
} from './cooking-mode.types';
import {
  buildDependencyBannerView,
  buildSheetStepViews,
  buildStepIngredientRows,
  buildStepTimerCardView,
  buildTimerPillViews,
  DEPENDENCY_BANNER_KEYS,
} from './cooking-mode.view-model';
import { confirmDependencyAdvance, DISCARD_DIALOG_KEYS, openSessionConfirmDialog } from './cooking-mode-dialogs';
import { CookingSessionLauncher } from './cooking-session-launcher';

/**
 * Distraction-free Cooking Mode rendered outside the app shell (`/cook/:id`).
 * Deliberately macro-free in both Simple and Macro Mode (The Parents Test).
 */
@Component({
  selector: 'app-cooking-mode',
  imports: [TranslocoPipe, ZenAlert, ZenButton, ZenIcon, ZenInput],
  host: { '(window:keydown)': 'onKeydown($event)' },
  templateUrl: './cooking-mode.html',
  styleUrl: './cooking-mode.scss',
})
export default class CookingModeView {
  readonly store = inject(CookingSessionStore);

  // Banner copy keys live with the builder that consumes them; `marker()` keeps them extractable.
  protected readonly dependencyBanner = computed<DependencyBannerView | null>(() => {
    const banner = this.store.dependencyBanner();
    if (!banner) return null;
    void this.#activeLang();
    return buildDependencyBannerView(
      banner,
      distinctStepLabelFor(this.store.steps(), banner.prereqId),
      DEPENDENCY_BANNER_KEYS,
      (key, params) => this.#transloco.translate<string>(key, params)
    );
  });

  protected readonly headerTitle = computed(() => {
    const step = this.store.currentStep();
    if (!step) return '';
    void this.#activeLang();
    const counter = this.#transloco.translate('COOKING.STEP_COUNTER', {
      current: this.store.currentStepIndex() + 1,
      total: this.store.totalSteps(),
    });
    const label = distinctStepLabel(step.label, this.store.currentStepIndex() + 1);
    // Middle-dot separator (prototype header row 2); the Active Cooking Banner keeps ": ".
    return label ? `${counter} · ${label}` : counter;
  });

  /** The family-note presence flag: the Notes button's amber accent + indicator gate (trimmed,
   *  matching the dialog's edit-mode gate and the API's trim-on-write). */
  protected readonly hasFamilyNote = computed(() => Boolean(this.store.recipe()?.note?.trim()));

  protected readonly stepIngredientRows = computed<readonly StepIngredientRow[]>(() => {
    if (!this.store.currentStep() || !this.store.recipe()) return [];
    void this.#activeLang();
    return this.#buildStepIngredientRows(this.store.currentStep());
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

  protected readonly sheetSteps = computed<readonly SheetStepView[]>(() => {
    const recipe = this.store.recipe();
    if (!recipe) return [];
    void this.#activeLang();
    return buildSheetStepViews({
      steps: this.store.steps(),
      scaleFactor: this.store.scaleFactor(),
      doneIds: this.store.completedStepIds(),
      mentionInputs: this.#mentionIngredientInputs(),
      fallbackName: this.#transloco.translate('RECIPES.INGREDIENT_FALLBACK'),
    });
  });

  /** Countdown card for the current step when it carries `timerSeconds` (prototype timer card). */
  protected readonly stepTimerCard = computed<StepTimerCardView | null>(() => {
    const step = this.store.currentStep();
    if (!step?.timerSeconds) return null;
    const timer = this.store.timers()[step.id] ?? null;
    const remaining = timer ? this.store.timerRemainingSeconds(timer) : step.timerSeconds;
    return buildStepTimerCardView(step, timer, remaining);
  });

  /** Sage Background Timer bar pills, ordered by step, with live countdowns. */
  protected readonly timerPills = computed<readonly TimerPillView[]>(() => {
    void this.#activeLang();
    return buildTimerPillViews({
      timers: this.store.timers(),
      steps: this.store.steps(),
      remainingFor: timer => this.store.timerRemainingSeconds(timer),
      labelFor: stepId => this.#pillStepLabel(stepId),
    });
  });

  // Timer editor: view-local draft keyed to the step it was opened for — navigating away
  // dismisses it because the key no longer matches the current step.
  protected readonly timerEditorStepId = signal<string | null>(null);
  protected readonly timerEditDraft = signal({ hours: '0', minutes: '0', seconds: '0' });
  protected readonly unitLabelKeys = UNIT_LABEL_KEYS;
  protected readonly alertTriangleIcon = AlertTriangleIcon;
  protected readonly bellRingIcon = BellRingIcon;
  protected readonly checkIcon = CheckIcon;
  protected readonly chevronDownIcon = ChevronDownIcon;
  protected readonly chevronLeftIcon = ChevronLeftIcon;
  protected readonly chevronRightIcon = ChevronRightIcon;
  protected readonly listPlusIcon = ListPlusIcon;
  protected readonly pauseIcon = PauseIcon;
  protected readonly pencilIcon = PencilIcon;
  protected readonly playIcon = PlayIcon;
  protected readonly rotateCcwIcon = RotateCcwIcon;
  protected readonly stickyNoteIcon = StickyNoteIcon;
  protected readonly volume2Icon = Volume2Icon;
  protected readonly volumeXIcon = VolumeXIcon;
  protected readonly xIcon = XIcon;
  protected readonly zapIcon = ZapIcon;
  protected readonly wakeLock = inject(WakeLockService);

  readonly #route = inject(ActivatedRoute);
  readonly #router = inject(Router);
  readonly #navHistory = inject(NavigationHistoryService);
  readonly #transloco = inject(TranslocoService);
  readonly #destroyRef = inject(DestroyRef);
  readonly #dialog = inject(ZenDialogService);
  readonly #toast = inject(ZenToastService);
  readonly #launcher = inject(CookingSessionLauncher);
  // Tracked by the computeds that translate strings so they re-run on language change.
  readonly #activeLang = toSignal(this.#transloco.langChanges$, { initialValue: this.#transloco.getActiveLang() });

  constructor() {
    void this.wakeLock.request();
    this.#destroyRef.onDestroy(() => this.wakeLock.release());
    this.#watchRouteParam();
    // A step change dismisses the open timer editor: its draft belongs to the step it was typed for.
    effect(() => {
      this.store.currentStepIndex();
      this.timerEditorStepId.set(null);
    });
  }

  protected onKeydown(event: KeyboardEvent): void {
    // Any open native dialog (family note, session confirm, All steps) keeps navigation and
    // Escape inert; the dialog's own close handling (Escape/backdrop/✕) owns the dismissal.
    if (document.querySelector('dialog[open]')) return;
    if (event.key === 'ArrowLeft') {
      this.store.previous();
    } else if (event.key === 'ArrowRight') {
      this.advance();
    } else if (event.key === 'Escape') {
      this.exitCooking();
    }
  }

  // The single forward seam for Next and ArrowRight: only the soft dependency confirmation guards
  // it. Previous, ArrowLeft, and jump navigations never route through here.
  protected advance(): void {
    const gate = this.store.dependencyGateForStep(this.store.currentStepIndex() + 1);
    if (!gate) {
      this.store.next();
      return;
    }
    void this.#confirmDependencyAdvance(gate);
  }

  /** Opens the family-note dialog; it owns read/edit/save through the store's saveFamilyNote. */
  protected openNotesDialog(): void {
    const recipe = this.store.recipe();
    if (!recipe) return;

    void this.#dialog.open<CookingNotesDialog, void, void>(CookingNotesDialog, {
      header: this.#transloco.translate('COOKING.NOTES'),
      description: recipe.title,
      icon: StickyNoteIcon,
      closeLabel: this.#transloco.translate('COMMON.CLOSE'),
      size: 'sm',
    });
  }

  /** Opens the centered All-steps modal: a read-only snapshot of every step, current highlighted. */
  protected openAllStepsDialog(): void {
    void this.#dialog.open<AllStepsDialog, { steps: readonly SheetStepView[]; currentStepId: string | null }, void>(
      AllStepsDialog,
      {
        header: this.#transloco.translate('COOKING.ALL_STEPS'),
        closeLabel: this.#transloco.translate('COMMON.CLOSE'),
        size: 'md',
        data: { steps: this.sheetSteps(), currentStepId: this.store.currentStepId() },
      }
    );
  }

  protected onToggleTimer(stepId: string): void {
    const timer = this.store.timers()[stepId];
    if (timer?.isRunning) {
      this.store.pauseTimer(stepId);
    } else {
      // Start with the editor open commits the clamped draft first — typed edits are never
      // silently discarded — and starts from the committed duration.
      if (this.timerEditorStepId() === stepId) {
        this.#commitTimerDraft(stepId);
      }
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
    this.#launcher.leave();
  }

  /**
   * Minimize: leave the view with the session alive — no confirmation, no `clearSession`.
   * `history.back()` is only safe when an in-app navigation completed since page load (the
   * tracker skips the initial navigation), so an F5 or direct visit on `/cook/:id` lands on
   * the resolved return target instead of backing out of the app.
   */
  protected minimizeCooking(): void {
    if (this.#navHistory.hasInAppHistory) {
      history.back();
      return;
    }
    void this.#router.navigateByUrl(this.#launcher.exitTarget());
  }

  /** Finish!: the session is done — a farewell toast, then clear it and leave without asking. */
  protected finishCooking(): void {
    this.#toast.show({ message: this.#transloco.translate('COOKING.FINISH_TOAST'), variant: 'success' });
    this.#launcher.leave();
  }

  /** Open the inline editor: pre-fill from the live remaining and pause a running timer. */
  protected openTimerEditor(): void {
    const step = this.store.currentStep();
    if (!step?.timerSeconds) return;
    const timer = this.store.timers()[step.id] ?? null;
    // Editing pauses the timer so the digits stop sliding under the cook's finger.
    if (timer?.isRunning) this.store.pauseTimer(step.id);
    const remaining = timer ? this.store.timerRemainingSeconds(timer) : step.timerSeconds;
    const [hours, minutes, seconds] = timerEditFields(remaining);
    this.timerEditDraft.set({ hours: String(hours), minutes: String(minutes), seconds: String(seconds) });
    this.timerEditorStepId.set(step.id);
  }

  /** Save the draft through the store; the per-field clamps live in `timerEditTotalSeconds`. */
  protected saveTimerEdit(): void {
    const step = this.store.currentStep();
    if (!step?.timerSeconds) return;
    this.#commitTimerDraft(step.id);
  }

  protected cancelTimerEdit(): void {
    this.timerEditorStepId.set(null);
  }

  /** Mirror the editor fields into the view-local draft; digits are sanitised at save time. */
  protected onTimerEditInput(part: 'hours' | 'minutes' | 'seconds', value: string | number | null): void {
    this.timerEditDraft.update(draft => ({ ...draft, [part]: value === null ? '' : String(value) }));
  }

  /** Commits the open draft through the store (clamped, landed paused) and closes the editor. */
  #commitTimerDraft(stepId: string): void {
    const { hours, minutes, seconds } = this.timerEditDraft();
    this.store.setTimerDuration(stepId, timerEditTotalSeconds(hours, minutes, seconds));
    this.timerEditorStepId.set(null);
  }

  #mentionIngredientInputs(): StepMentionIngredientInput[] {
    const recipe = this.store.recipe();
    if (!recipe) return [];
    return toStepMentionIngredients(recipe.ingredients, key => this.#transloco.translate(key));
  }

  /** The pill label: the distinct label, else the translated "Step N" fallback — a pill always shows one. */
  #pillStepLabel(stepId: string): string {
    const steps = this.store.steps();
    const index = steps.findIndex(step => step.id === stepId);
    const stepNumber = Math.max(index + 1, 1);
    return (
      distinctStepLabelFor(steps, stepId) ||
      this.#transloco.translate<string>('RECIPES.STEP_DEFAULT_LABEL', { number: stepNumber })
    );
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
    // Resolve before clearSession(): the 404 check reads the error state it resets.
    const target = this.#exitTarget();
    this.store.clearSession();
    void this.#router.navigateByUrl(target);
  }

  /** Where exits land: the validated launch source, or the cookbook when the recipe 404s. */
  #exitTarget(): string {
    // On 404 the default returnTo (/recipes/:id) is the missing recipe's own Kartka,
    // so Back falls back to the cookbook instead of landing on another 404.
    return this.store.isRecipeMissing() ? '/recipes' : this.returnTo();
  }

  async #confirmDiscardAndExit(): Promise<void> {
    const confirmed = await openSessionConfirmDialog(this.#dialog, this.#transloco, DISCARD_DIALOG_KEYS);
    if (confirmed) this.#launcher.leave();
  }

  /** The soft forward-entry confirmation: acknowledging here is what keeps later entries silent. */
  async #confirmDependencyAdvance(gate: StepDependencyGate): Promise<void> {
    const confirmed = await confirmDependencyAdvance(
      this.#dialog,
      this.#transloco,
      gate,
      distinctStepLabelFor(this.store.steps(), gate.prereqId)
    );
    if (!confirmed) return;
    this.store.acknowledgeDependency(gate.targetStepId);
    this.store.next();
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
        this.#launcher.launch(id, inputs.returnTo, inputs.cookPortions);
      });
  }
}
