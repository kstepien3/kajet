import type { StepTextSegment } from '@kajet/nutrition-engine';
import type { RecipeIngredient } from '@kajet/shared-contracts';

export interface StepIngredientRow {
  readonly id: string;
  readonly name: string;
  readonly quantity: number;
  readonly unit: RecipeIngredient['unit'];
}

export interface SheetStepView {
  readonly id: string;
  readonly number: number;
  /** The distinct label ('' when redundant or missing — the number badge carries it). */
  readonly label: string;
  readonly timerMinutes: number | null;
  readonly isDone: boolean;
  readonly segments: readonly StepTextSegment[];
}

export interface TimerPillView {
  readonly stepId: string;
  readonly stepNumber: number;
  readonly label: string;
  readonly countdown: string;
  readonly isRunning: boolean;
  readonly isFinished: boolean;
  readonly isAcknowledged: boolean;
  /** Finished and still waiting for a tap: the terracotta state that carries the bell bounce. */
  readonly isFinishedUnacknowledged: boolean;
}

export interface StepTimerCardView {
  readonly stepId: string;
  readonly countdown: string;
  readonly isRunning: boolean;
  readonly hasStarted: boolean;
  readonly isFinished: boolean;
  /** ±1 min gating off the live remaining; both buttons render only while the timer is live. */
  readonly canSubtractMinute: boolean;
  readonly canAddMinute: boolean;
}

export interface SessionConfirmKeys {
  readonly title: string;
  readonly body: string;
  readonly action: string;
}

/** The translated, render-ready Step Dependency banner for the current step. */
export interface DependencyBannerView {
  /** 0-based index of the prerequisite step, for the banner's quick-jump. */
  readonly prereqIndex: number;
  readonly prereqNumber: number;
  readonly text: string;
}
