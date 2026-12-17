import type { StepTimerState } from './cooking-session.types';
import {
  editedTimerState,
  expireInTimers,
  formatTimerCountdown,
  hasRunningTimers,
  overdueStepIds,
  pausedTimerState,
  remainingSecondsFor,
  runningTimerState,
  timerEditFields,
  timerEditTotalSeconds,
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

describe('editedTimerState', () => {
  it('should build a paused state with the edited duration as both remaining and total', () => {
    const edited = editedTimerState('step-1', 754);

    expect(edited).toEqual({
      stepId: 'step-1',
      totalSeconds: 754,
      remainingSeconds: 754,
      targetEndTimestampMs: null,
      isRunning: false,
      isFinished: false,
      isAcknowledged: false,
    });
  });

  it('should clamp the edited duration to the 1-second floor', () => {
    expect(editedTimerState('step-1', 0).remainingSeconds).toBe(1);
    expect(editedTimerState('step-1', -30).remainingSeconds).toBe(1);
    expect(editedTimerState('step-1', 1).remainingSeconds).toBe(1);
  });

  it('should clamp the edited duration to the 86399-second (23:59:59) cap', () => {
    expect(editedTimerState('step-1', 86_399).remainingSeconds).toBe(86_399);
    expect(editedTimerState('step-1', 90_000).remainingSeconds).toBe(86_399);
  });

  it('should floor fractional seconds to whole ones', () => {
    expect(editedTimerState('step-1', 61.9).remainingSeconds).toBe(61);
  });
});

describe('timerEditFields', () => {
  it("should split a duration into the editor's h/m/s fields", () => {
    expect(timerEditFields(3570)).toEqual([0, 59, 30]);
    expect(timerEditFields(360)).toEqual([0, 6, 0]);
    expect(timerEditFields(3600)).toEqual([1, 0, 0]);
    expect(timerEditFields(3661)).toEqual([1, 1, 1]);
  });

  it('should floor and clamp fractional or negative durations to whole non-negative fields', () => {
    expect(timerEditFields(65.9)).toEqual([0, 1, 5]);
    expect(timerEditFields(0)).toEqual([0, 0, 0]);
    expect(timerEditFields(-30)).toEqual([0, 0, 0]);
  });
});

describe('timerEditTotalSeconds', () => {
  it('should combine the typed h/m/s fields into total seconds', () => {
    expect(timerEditTotalSeconds('0', '6', '0')).toBe(360);
    expect(timerEditTotalSeconds('1', '1', '1')).toBe(3661);
  });

  it('should clamp each field to its own cap (hours 23, minutes and seconds 59)', () => {
    expect(timerEditTotalSeconds('0', '75', '30')).toBe(3570);
    expect(timerEditTotalSeconds('24', '0', '0')).toBe(23 * 3600);
    expect(timerEditTotalSeconds('99', '99', '99')).toBe(23 * 3600 + 59 * 60 + 59);
  });

  it('should read only digits from each field and treat anything else as zero', () => {
    expect(timerEditTotalSeconds('', '1', '2')).toBe(62);
    expect(timerEditTotalSeconds('a', '5', 'x')).toBe(300);
    expect(timerEditTotalSeconds('5a', '0', '0')).toBe(5 * 3600);
  });
});
