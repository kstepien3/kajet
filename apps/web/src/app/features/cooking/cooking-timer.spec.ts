import type { StepTimerState } from './cooking-session.types';
import {
  adjustedTimerState,
  expireInTimers,
  formatTimerCountdown,
  hasRunningTimers,
  overdueStepIds,
  pausedTimerState,
  remainingSecondsFor,
  runningTimerState,
  TIMER_ADJUSTMENT_CAP_SECONDS,
  TIMER_ADJUSTMENT_QUANTUM_SECONDS,
  timerAdjustmentAvailability,
} from './cooking-timer';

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

describe('formatTimerCountdown', () => {
  it('should format sub-hour seconds as zero-padded MM:SS', () => {
    expect(formatTimerCountdown(0)).toBe('00:00');
    expect(formatTimerCountdown(5)).toBe('00:05');
    expect(formatTimerCountdown(59)).toBe('00:59');
    expect(formatTimerCountdown(60)).toBe('01:00');
    expect(formatTimerCountdown(65)).toBe('01:05');
    expect(formatTimerCountdown(360)).toBe('06:00');
  });

  it('should keep counting minutes past 59 up to the last second below one hour', () => {
    expect(formatTimerCountdown(3599)).toBe('59:59');
  });

  it('should switch to zero-padded HH:MM:SS at one hour and above', () => {
    expect(formatTimerCountdown(3600)).toBe('01:00:00');
    expect(formatTimerCountdown(3661)).toBe('01:01:01');
    expect(formatTimerCountdown(14400)).toBe('04:00:00');
  });
});

describe('remainingSecondsFor', () => {
  it('should derive the live countdown from targetEndTimestampMs while running', () => {
    const running = timer({
      remainingSeconds: 360,
      targetEndTimestampMs: 10_000,
      isRunning: true,
    });

    // The countdown rounds up so `00:01` covers the final second, hitting 00:00 at the target.
    expect(remainingSecondsFor(running, 10_000 - 360_000)).toBe(360);
    expect(remainingSecondsFor(running, 10_000 - 359_001)).toBe(360);
    expect(remainingSecondsFor(running, 10_000 - 359_000)).toBe(359);
    expect(remainingSecondsFor(running, 10_000 - 1_500)).toBe(2);
    expect(remainingSecondsFor(running, 10_000 - 1_000)).toBe(1);
    expect(remainingSecondsFor(running, 10_000 - 1)).toBe(1);
    expect(remainingSecondsFor(running, 10_000)).toBe(0);
  });

  it('should clamp the derived countdown at zero when the target already passed', () => {
    const running = timer({ targetEndTimestampMs: 10_000, isRunning: true });
    expect(remainingSecondsFor(running, 999_000)).toBe(0);
  });

  it('should return the frozen remainingSeconds while paused or finished', () => {
    const paused = timer({ remainingSeconds: 120 });
    expect(remainingSecondsFor(paused, 5_000)).toBe(120);

    const finished = timer({ remainingSeconds: 0, isFinished: true });
    expect(remainingSecondsFor(finished, 5_000)).toBe(0);
  });
});

describe('timer state transitions', () => {
  it('should build a fresh running round anchored to nowMs', () => {
    const running = runningTimerState('step-1', 360, undefined, 1_000);

    expect(running).toEqual({
      stepId: 'step-1',
      totalSeconds: 360,
      remainingSeconds: 360,
      targetEndTimestampMs: 361_000,
      isRunning: true,
      isFinished: false,
      isAcknowledged: false,
    });
  });

  it('should resume a paused timer from its frozen remainingSeconds', () => {
    const paused = timer({ remainingSeconds: 120 });
    const resumed = runningTimerState('step-1', 360, paused, 1_000);

    expect(resumed.remainingSeconds).toBe(120);
    expect(resumed.targetEndTimestampMs).toBe(121_000);
    expect(resumed.isRunning).toBe(true);
  });

  it('should start a new round when resuming a finished timer', () => {
    const finished = timer({ remainingSeconds: 0, isFinished: true });
    const resumed = runningTimerState('step-1', 360, finished, 1_000);

    expect(resumed.remainingSeconds).toBe(360);
    expect(resumed.isFinished).toBe(false);
  });

  it('should freeze a running timer at its derived remaining seconds', () => {
    const running = timer({ remainingSeconds: 360, targetEndTimestampMs: 10_000, isRunning: true });
    const paused = pausedTimerState(running, 8_500);

    expect(paused.isRunning).toBe(false);
    expect(paused.remainingSeconds).toBe(2);
    expect(paused.targetEndTimestampMs).toBeNull();
  });

  it('should re-anchor a running timer target from its derived remaining', () => {
    const running = timer({ remainingSeconds: 360, targetEndTimestampMs: 10_000, isRunning: true });
    const adjusted = adjustedTimerState(running, 60, 360, 5_000);

    // Derived remaining at nowMs 5_000: ceil((10_000 - 5_000) / 1000) = 5, plus the +60 delta.
    expect(adjusted).toMatchObject({ remainingSeconds: 65, targetEndTimestampMs: 70_000, isRunning: true });
  });

  it('should shift the frozen remaining of a paused timer', () => {
    const paused = timer({ remainingSeconds: 300 });
    const adjusted = adjustedTimerState(paused, -60, 360, 5_000);

    expect(adjusted).toMatchObject({ remainingSeconds: 240, targetEndTimestampMs: null, isRunning: false });
  });

  it('should reject finished timers and shifts landing at or below zero', () => {
    const finished = timer({ remainingSeconds: 0, isFinished: true });
    expect(adjustedTimerState(finished, 60, 360, 5_000)).toBeNull();

    const running = timer({ remainingSeconds: 90, targetEndTimestampMs: 95_000, isRunning: true });
    // Derived remaining 90 at nowMs 5_000; the -120 shift lands at -30 and is rejected.
    expect(adjustedTimerState(running, -120, 360, 5_000)).toBeNull();
  });

  it('should reject a negative shift while remaining is 60 seconds or less', () => {
    const paused = timer({ remainingSeconds: 60 });
    expect(adjustedTimerState(paused, -60, 360, 5_000)).toBeNull();
    expect(adjustedTimerState(paused, -30, 360, 5_000)).toBeNull();
    // Positive shifts stay allowed at any remaining.
    expect(adjustedTimerState(paused, 60, 360, 5_000)).toMatchObject({ remainingSeconds: 120 });
  });

  it('should cap the adjusted remaining at max(4h, step timerSeconds)', () => {
    const running = timer({ remainingSeconds: 360, targetEndTimestampMs: 365_000, isRunning: true });

    expect(adjustedTimerState(running, 10 * 3600, 360, 5_000)).toMatchObject({ remainingSeconds: 4 * 3600 });
    expect(adjustedTimerState(running, 10 * 3600, 5 * 3600, 5_000)).toMatchObject({ remainingSeconds: 5 * 3600 });
  });

  it('should transition only the given step ids to finished in a new record', () => {
    const first = timer({ stepId: 'step-1', targetEndTimestampMs: 10_000, isRunning: true });
    const second = timer({ stepId: 'step-2', targetEndTimestampMs: 20_000, isRunning: true });
    const timers = { 'step-1': first, 'step-2': second };

    const expired = expireInTimers(timers, ['step-1']);

    expect(expired['step-1']).toMatchObject({ isFinished: true, isRunning: false, remainingSeconds: 0 });
    expect(expired['step-1'].targetEndTimestampMs).toBeNull();
    // The source record stays untouched and the other timer keeps running.
    expect(timers['step-1'].isRunning).toBe(true);
    expect(expired['step-2']).toBe(second);
  });

  it('should list only running timers whose target already passed', () => {
    const running = timer({ stepId: 'step-1', targetEndTimestampMs: 10_000, isRunning: true });
    const paused = timer({ stepId: 'step-2' });
    const upcoming = timer({ stepId: 'step-3', targetEndTimestampMs: 30_000, isRunning: true });

    expect(overdueStepIds({ 'step-1': running, 'step-2': paused, 'step-3': upcoming }, 20_000)).toEqual(['step-1']);
    expect(overdueStepIds({ 'step-1': running }, 9_000)).toEqual([]);
  });

  it('should detect running timers for the tick interval', () => {
    expect(hasRunningTimers({})).toBe(false);
    expect(hasRunningTimers({ 'step-1': timer({ isRunning: true }) })).toBe(true);
    expect(hasRunningTimers({ 'step-1': timer() })).toBe(false);
  });
});

describe('timerAdjustmentAvailability', () => {
  it('should gate the -1 button at the 60-second floor', () => {
    expect(timerAdjustmentAvailability(61, 360).canSubtract).toBe(true);
    expect(timerAdjustmentAvailability(60, 360).canSubtract).toBe(false);
    expect(timerAdjustmentAvailability(0, 360).canSubtract).toBe(false);
  });

  it('should gate the +1 button at the max(4h, step timerSeconds) cap', () => {
    // A 6-minute step caps at 4h; +1 stays available up to the second before the cap.
    expect(timerAdjustmentAvailability(360, 360).canAdd).toBe(true);
    expect(timerAdjustmentAvailability(4 * 3600 - 60, 360).canAdd).toBe(true);
    expect(timerAdjustmentAvailability(4 * 3600 - 59, 360).canAdd).toBe(false);
    // A 5-hour step raises the cap to its own duration.
    expect(timerAdjustmentAvailability(5 * 3600 - 60, 5 * 3600).canAdd).toBe(true);
    expect(timerAdjustmentAvailability(5 * 3600 - 59, 5 * 3600).canAdd).toBe(false);
  });
});

describe('timer adjustment clamps keep button gating and state mutation in agreement', () => {
  const NOW_MS = 5_000;

  // Boundary rows: the 60s floor (60s/61s remaining) and the cap edge at exactly
  // max(4h, timerSeconds) — including a step long enough to raise the cap to its own duration.
  const rows = [
    { remaining: 60, stepTimerSeconds: 360 },
    { remaining: 61, stepTimerSeconds: 360 },
    { remaining: TIMER_ADJUSTMENT_CAP_SECONDS - 60, stepTimerSeconds: 360 },
    { remaining: TIMER_ADJUSTMENT_CAP_SECONDS - 59, stepTimerSeconds: 360 },
    { remaining: TIMER_ADJUSTMENT_CAP_SECONDS, stepTimerSeconds: 360 },
    { remaining: 5 * 3600 - 60, stepTimerSeconds: 5 * 3600 },
    { remaining: 5 * 3600 - 59, stepTimerSeconds: 5 * 3600 },
    { remaining: 5 * 3600, stepTimerSeconds: 5 * 3600 },
  ];

  it.each(rows)(
    'should agree between the ±1 buttons and adjustedTimerState at $remaining s remaining (step $stepTimerSeconds s)',
    row => {
      // The same row through both timer shapes: paused (frozen remaining) and running
      // (target anchored so the derived remaining equals the row's).
      const states = [
        timer({ remainingSeconds: row.remaining }),
        timer({
          remainingSeconds: row.remaining,
          targetEndTimestampMs: NOW_MS + row.remaining * 1000,
          isRunning: true,
        }),
      ];

      for (const state of states) {
        const availability = timerAdjustmentAvailability(row.remaining, row.stepTimerSeconds);

        const subtracted = adjustedTimerState(state, -TIMER_ADJUSTMENT_QUANTUM_SECONDS, row.stepTimerSeconds, NOW_MS);
        expect(availability.canSubtract).toBe(subtracted !== null);
        if (subtracted) {
          expect(subtracted.remainingSeconds).toBe(row.remaining - TIMER_ADJUSTMENT_QUANTUM_SECONDS);
        }

        const added = adjustedTimerState(state, TIMER_ADJUSTMENT_QUANTUM_SECONDS, row.stepTimerSeconds, NOW_MS);
        // +1 enables exactly when the mutation applies the FULL quantum: past the cap the button
        // disables even though the defensive clamp would still cap the value at the edge.
        expect(availability.canAdd).toBe(
          added !== null && added.remainingSeconds === row.remaining + TIMER_ADJUSTMENT_QUANTUM_SECONDS
        );
      }
    }
  );
});
