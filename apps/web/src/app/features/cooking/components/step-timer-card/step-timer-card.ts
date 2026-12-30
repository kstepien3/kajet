import { Component, effect, inject, input, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { CheckIcon, PauseIcon, PencilIcon, PlayIcon, RotateCcwIcon, XIcon } from '@ui/icon/icons';
import { ZenInput } from '@ui/input';

import { timerEditFields, timerEditTotalSeconds } from '../../cooking-timer';
import { CookingSessionStore } from '../../store/cooking-session.store';
import type { StepTimerCardView } from '../../views/cooking-mode/cooking-mode.types';

/**
 * The step's Countdown card: the live timer with Start/Pause/Restart, Reset, and the inline
 * duration editor. The editor draft is view-local and keyed to the step it was opened for —
 * navigating away dismisses it because the key no longer matches the current step.
 */
@Component({
  selector: 'app-step-timer-card',
  templateUrl: './step-timer-card.html',
  styleUrl: './step-timer-card.scss',
  imports: [TranslocoPipe, ZenButton, ZenIcon, ZenInput],
})
export class StepTimerCard {
  readonly stepTimerCard = input<StepTimerCardView | null>(null);

  // Timer editor: view-local draft keyed to the step it was opened for — navigating away
  // dismisses it because the key no longer matches the current step.
  protected readonly timerEditorStepId = signal<string | null>(null);
  protected readonly timerEditDraft = signal({ hours: '0', minutes: '0', seconds: '0' });

  protected readonly store = inject(CookingSessionStore);

  protected readonly checkIcon = CheckIcon;
  protected readonly pauseIcon = PauseIcon;
  protected readonly pencilIcon = PencilIcon;
  protected readonly playIcon = PlayIcon;
  protected readonly rotateCcwIcon = RotateCcwIcon;
  protected readonly xIcon = XIcon;

  constructor() {
    // A step change dismisses the open timer editor: its draft belongs to the step it was typed for.
    effect(() => {
      this.store.currentStepIndex();
      this.timerEditorStepId.set(null);
    });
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
}
