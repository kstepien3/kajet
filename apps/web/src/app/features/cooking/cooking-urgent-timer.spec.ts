import type { StepTimerState } from './cooking-session.types';
import { mostUrgentTimerChip } from './cooking-urgent-timer';

const STEPS = [{ id: 'step-1', label: 'Simmer sauce' }, { id: 'step-2', label: 'Set eggs' }, { id: 'step-3' }];

const FALLBACK_LABEL = (stepNumber: number): string => `Step ${stepNumber}`;
const REMAINING = (timerState: StepTimerState): number => timerState.remainingSeconds;

function timer(overrides: Partial<StepTimerState> = {}): StepTimerState {
  return {
    stepId: 'step-1',
    totalSeconds: 360,
    remainingSeconds: 360,
    targetEndTimestampMs: null,
    isRunning: false,
    isFinished: false,
    isAcknowledged: false,
    ...overrides,
  };
}

describe('mostUrgentTimerChip', () => {
  it('should return null when no timer needs attention', () => {
    expect(
      mostUrgentTimerChip({ timers: {}, steps: STEPS, remainingFor: REMAINING, fallbackLabel: FALLBACK_LABEL })
    ).toBeNull();

    // Paused and acknowledged-finished timers are never urgent.
    const paused = timer({ remainingSeconds: 60 });
    const acknowledged = timer({ isFinished: true, isAcknowledged: true, remainingSeconds: 0 });
    expect(
      mostUrgentTimerChip({
        timers: { 'step-1': paused, 'step-2': acknowledged },
        steps: STEPS,
        remainingFor: REMAINING,
        fallbackLabel: FALLBACK_LABEL,
      })
    ).toBeNull();
  });

  it('should surface the finished-unacknowledged timer over a running one with less remaining', () => {
    const running = timer({ stepId: 'step-1', remainingSeconds: 30, isRunning: true });
    const finished = timer({ stepId: 'step-2', remainingSeconds: 0, isFinished: true });

    const chip = mostUrgentTimerChip({
      timers: { 'step-1': running, 'step-2': finished },
      steps: STEPS,
      remainingFor: REMAINING,
      fallbackLabel: FALLBACK_LABEL,
    });

    expect(chip).toEqual({
      stepId: 'step-2',
      label: 'Set eggs',
      countdown: '00:00',
      isFinishedUnacknowledged: true,
    });
  });

  it('should pick the earliest step order among several finished-unacknowledged timers', () => {
    const chip = mostUrgentTimerChip({
      timers: {
        'step-2': timer({ stepId: 'step-2', remainingSeconds: 0, isFinished: true }),
        'step-1': timer({ stepId: 'step-1', remainingSeconds: 0, isFinished: true }),
      },
      steps: STEPS,
      remainingFor: REMAINING,
      fallbackLabel: FALLBACK_LABEL,
    });

    expect(chip?.stepId).toBe('step-1');
  });

  it('should pick the soonest remaining among running timers, breaking ties by step order', () => {
    const chip = mostUrgentTimerChip({
      timers: {
        'step-2': timer({ stepId: 'step-2', remainingSeconds: 120, isRunning: true }),
        'step-1': timer({ stepId: 'step-1', remainingSeconds: 300, isRunning: true }),
      },
      steps: STEPS,
      remainingFor: REMAINING,
      fallbackLabel: FALLBACK_LABEL,
    });
    expect(chip?.stepId).toBe('step-2');

    const tie = mostUrgentTimerChip({
      timers: {
        'step-2': timer({ stepId: 'step-2', remainingSeconds: 90, isRunning: true }),
        'step-1': timer({ stepId: 'step-1', remainingSeconds: 90, isRunning: true }),
      },
      steps: STEPS,
      remainingFor: REMAINING,
      fallbackLabel: FALLBACK_LABEL,
    });
    expect(tie?.stepId).toBe('step-1');
  });

  it('should format the countdown hour-plus as zero-padded HH:MM:SS', () => {
    const chip = mostUrgentTimerChip({
      timers: { 'step-1': timer({ remainingSeconds: 7_325, isRunning: true }) },
      steps: STEPS,
      remainingFor: REMAINING,
      fallbackLabel: FALLBACK_LABEL,
    });

    expect(chip?.countdown).toBe('02:02:05');
    expect(chip?.isFinishedUnacknowledged).toBe(false);
  });

  it('should fall back to the step number when the step carries no label', () => {
    const chip = mostUrgentTimerChip({
      timers: { 'step-3': timer({ stepId: 'step-3', remainingSeconds: 45, isRunning: true }) },
      steps: STEPS,
      remainingFor: REMAINING,
      fallbackLabel: FALLBACK_LABEL,
    });

    expect(chip?.label).toBe('Step 3');
  });

  it('should dedup a default-style step label to the translated fallback', () => {
    // A step labeled "Krok 1" at position 1 repeats the default name: the chip must show the
    // UI-language fallback ("Step 1"), never the raw redundant label.
    const chip = mostUrgentTimerChip({
      timers: { 'step-1': timer({ stepId: 'step-1', remainingSeconds: 45, isRunning: true }) },
      steps: [{ id: 'step-1', label: 'Krok 1' }],
      remainingFor: REMAINING,
      fallbackLabel: FALLBACK_LABEL,
    });

    expect(chip?.label).toBe('Step 1');
  });

  it('should keep a distinct label even when it resembles the default name', () => {
    const chip = mostUrgentTimerChip({
      timers: { 'step-2': timer({ stepId: 'step-2', remainingSeconds: 45, isRunning: true }) },
      steps: [{ id: 'step-2', label: 'Step 2x' }],
      remainingFor: REMAINING,
      fallbackLabel: FALLBACK_LABEL,
    });

    expect(chip?.label).toBe('Step 2x');
  });

  it('should clamp the fallback number for a timer whose step vanished from the recipe', () => {
    const chip = mostUrgentTimerChip({
      timers: { 'ghost-step': timer({ stepId: 'ghost-step', remainingSeconds: 10, isRunning: true }) },
      steps: STEPS,
      remainingFor: REMAINING,
      fallbackLabel: FALLBACK_LABEL,
    });

    expect(chip?.label).toBe('Step 1');
  });
});
