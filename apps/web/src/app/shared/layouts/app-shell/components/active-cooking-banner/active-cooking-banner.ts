import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ZenButton } from '@ui/button';
import { ZenDialogService } from '@ui/dialog';
import { ZenIcon } from '@ui/icon';
import { BellRingIcon, XIcon } from '@ui/icon/icons';

import {
  CookingPaths,
  CookingSessionConfirmDialog,
  CookingSessionStore,
  distinctStepLabel,
  mostUrgentTimerChip,
} from '@/features/cooking';

/**
 * The Active Cooking Banner: a compact docked card in the app shell's docking slot that
 * surfaces the persisted cooking session outside `/cook/:id` — recipe title, current step,
 * and the most-urgent Background Timer. The whole card taps back into Cooking Mode at the
 * session's recipe; the ✕ sibling opens the discard confirmation and clears the session.
 */
@Component({
  selector: 'zen-active-cooking-banner',
  templateUrl: './active-cooking-banner.html',
  styleUrl: './active-cooking-banner.scss',
  imports: [RouterLink, TranslocoPipe, ZenButton, ZenIcon],
})
export class ActiveCookingBanner {
  readonly store = inject(CookingSessionStore);

  protected readonly cookPath = `/${CookingPaths.ROOT}`;
  /** The shell never mounts on `/cook/:id` and hydration gates on auth, so no route check is needed. */
  protected readonly isVisible = computed(() => this.store.hasActiveSession());
  protected readonly recipeId = computed(() => this.store.recipe()?.id ?? '');
  protected readonly title = computed(() => this.store.recipe()?.title ?? '');

  /** `Step X of Y` plus the step's distinct label (": " separator); the label is omitted when redundant. */
  protected readonly stepText = computed(() => {
    const step = this.store.currentStep();
    if (!step) return '';
    void this.#activeLang();
    const counter = this.#transloco.translate('COOKING.STEP_COUNTER', {
      current: this.store.currentStepIndex() + 1,
      total: this.store.totalSteps(),
    });
    const label = distinctStepLabel(step.label, this.store.currentStepIndex() + 1);
    return label ? `${counter}: ${label}` : counter;
  });

  /** The most-urgent timer chip: finished-unacknowledged first, else the soonest remaining. */
  protected readonly timerChip = computed(() => {
    void this.#activeLang();
    return mostUrgentTimerChip({
      timers: this.store.timers(),
      steps: this.store.steps(),
      remainingFor: timer => this.store.timerRemainingSeconds(timer),
      fallbackLabel: number => this.#transloco.translate('RECIPES.STEP_DEFAULT_LABEL', { number }),
    });
  });

  protected readonly bellRingIcon = BellRingIcon;
  protected readonly xIcon = XIcon;

  readonly #transloco = inject(TranslocoService);
  readonly #dialog = inject(ZenDialogService);
  // Tracked by the computeds that translate strings so they re-run on language change.
  readonly #activeLang = toSignal(this.#transloco.langChanges$, { initialValue: this.#transloco.getActiveLang() });

  /** The ✕ is a sibling of the tap target, so its click never reaches the banner's link. */
  protected onDismiss(): void {
    void this.#confirmDiscard();
  }

  async #confirmDiscard(): Promise<void> {
    const ref = this.#dialog.open<CookingSessionConfirmDialog, { body: string; confirmLabel: string }, boolean>(
      CookingSessionConfirmDialog,
      {
        header: this.#transloco.translate('COOKING.DISCARD_TITLE'),
        closeLabel: this.#transloco.translate('COMMON.CLOSE'),
        size: 'sm',
        data: {
          body: this.#transloco.translate('COOKING.DISCARD_BODY'),
          confirmLabel: this.#transloco.translate('COOKING.DISCARD_ACTION'),
        },
      }
    );
    if (await ref.closed) this.store.clearSession();
  }
}
