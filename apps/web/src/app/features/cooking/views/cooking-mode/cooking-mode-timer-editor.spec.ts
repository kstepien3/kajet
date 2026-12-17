import { vi } from 'vitest';

import {
  cleanupCookingModeTestState,
  click,
  setupCookingModeView as setup,
  text,
} from '../../testing/cooking-mode-view-harness';

/** Sets a timer editor field's native input and dispatches the event ZenInput listens for. */
function setEditInput(el: HTMLElement, testId: string, value: string): void {
  const input = el.querySelector<HTMLInputElement>(`[data-testid="${testId}"] input`);
  if (!input) throw new Error(`Missing timer editor input ${testId}`);
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

/** The h/m/s draft values of the open timer editor, in field order. */
function editInputValues(el: HTMLElement): string[] {
  return ['hours', 'minutes', 'seconds'].map(part => {
    const input = el.querySelector<HTMLInputElement>(`[data-testid="cooking-timer-edit-input-${part}"] input`);
    return input?.value ?? '';
  });
}

describe('CookingModeView timer editor', () => {
  afterEach(() => {
    cleanupCookingModeTestState();
  });

  it('should open an inline editor from the countdown, pre-filled from the live remaining, and pause a running timer', async () => {
    vi.useFakeTimers();
    const { el, fixture, httpTesting, store } = await setup({ skipStable: true });
    await vi.advanceTimersByTimeAsync(0);

    click(el, 'cooking-timer-toggle-button');
    await vi.advanceTimersByTimeAsync(65_000);
    fixture.detectChanges();
    expect(text(el, 'cooking-timer-countdown')).toBe('04:55');

    click(el, 'cooking-timer-edit-button');
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();

    // Editing pauses the timer so the digits stop sliding under the cook's finger.
    expect(store.timers()['step-1']?.isRunning).toBe(false);
    expect(el.querySelector('[data-testid="cooking-timer-edit-input-hours"]')).not.toBeNull();
    expect(editInputValues(el)).toEqual(['0', '4', '55']);
    // The countdown display gives way to the editor while it is open.
    expect(el.querySelector('[data-testid="cooking-timer-countdown"]')).toBeNull();

    httpTesting.verify();
  });

  it('should save the edited duration through the store, clamped per field, and close the editor', async () => {
    vi.useFakeTimers();
    const { el, fixture, httpTesting, store } = await setup({ skipStable: true });
    await vi.advanceTimersByTimeAsync(0);

    click(el, 'cooking-timer-edit-button');
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();

    // 0h 75m 30s typed: the minutes field clamps to 59, so the save lands on 00:59:30.
    setEditInput(el, 'cooking-timer-edit-input-minutes', '75');
    setEditInput(el, 'cooking-timer-edit-input-seconds', '30');
    click(el, 'cooking-timer-save-button');
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();

    expect(store.timers()['step-1']).toMatchObject({
      totalSeconds: 3570,
      remainingSeconds: 3570,
      isRunning: false,
      isFinished: false,
    });
    expect(text(el, 'cooking-timer-countdown')).toBe('59:30');
    expect(el.querySelector('[data-testid="cooking-timer-edit-input-hours"]')).toBeNull();
    // The edited entry counts as started: Reset is available.
    expect(el.querySelector('[data-testid="cooking-timer-reset-button"]')).not.toBeNull();

    httpTesting.verify();
  });

  it('should cancel the edit, keeping the timer paused at its frozen remaining', async () => {
    vi.useFakeTimers();
    const { el, fixture, httpTesting, store } = await setup({ skipStable: true });
    await vi.advanceTimersByTimeAsync(0);

    click(el, 'cooking-timer-toggle-button');
    await vi.advanceTimersByTimeAsync(60_000);
    click(el, 'cooking-timer-edit-button');
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();

    setEditInput(el, 'cooking-timer-edit-input-minutes', '30');
    click(el, 'cooking-timer-cancel-edit-button');
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="cooking-timer-edit-input-hours"]')).toBeNull();
    expect(text(el, 'cooking-timer-countdown')).toBe('05:00');
    // Cancel closes the editor but leaves the timer paused at the pre-edit remaining.
    expect(store.timers()['step-1']).toMatchObject({ isRunning: false, remainingSeconds: 300 });

    httpTesting.verify();
  });

  it('should reset the editor draft when the step changes', async () => {
    vi.useFakeTimers();
    const { el, fixture, httpTesting } = await setup({ skipStable: true });
    await vi.advanceTimersByTimeAsync(0);

    click(el, 'cooking-timer-edit-button');
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
    setEditInput(el, 'cooking-timer-edit-input-minutes', '99');

    // Leaving the step closes the editor; returning re-opens it with the pre-fill, not the draft.
    click(el, 'cooking-next-button');
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="cooking-timer-edit-input-hours"]')).toBeNull();

    click(el, 'cooking-previous-button');
    await vi.advanceTimersByTimeAsync(0);
    click(el, 'cooking-timer-edit-button');
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
    expect(editInputValues(el)).toEqual(['0', '6', '0']);

    httpTesting.verify();
  });

  it('should commit the typed draft and start from it when Start is pressed with the editor open', async () => {
    vi.useFakeTimers();
    const { el, fixture, httpTesting, store } = await setup({ skipStable: true });
    await vi.advanceTimersByTimeAsync(0);

    click(el, 'cooking-timer-edit-button');
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();

    // 0h 2m 30s typed, then Start: the draft commits instead of being silently discarded.
    setEditInput(el, 'cooking-timer-edit-input-minutes', '2');
    setEditInput(el, 'cooking-timer-edit-input-seconds', '30');
    click(el, 'cooking-timer-toggle-button');
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="cooking-timer-edit-input-hours"]')).toBeNull();
    expect(store.timers()['step-1']).toMatchObject({ remainingSeconds: 150, isRunning: true });
    expect(text(el, 'cooking-timer-countdown')).toBe('02:30');

    httpTesting.verify();
  });

  it('should start from the pre-filled remaining when Start is pressed with the editor open untouched', async () => {
    vi.useFakeTimers();
    const { el, fixture, httpTesting, store } = await setup({ skipStable: true });
    await vi.advanceTimersByTimeAsync(0);

    click(el, 'cooking-timer-edit-button');
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();

    // No digits typed: the commit re-lands the pre-filled step duration and the timer starts.
    click(el, 'cooking-timer-toggle-button');
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="cooking-timer-edit-input-hours"]')).toBeNull();
    expect(store.timers()['step-1']).toMatchObject({ remainingSeconds: 360, isRunning: true });
    expect(text(el, 'cooking-timer-countdown')).toBe('06:00');

    httpTesting.verify();
  });

  it('should clamp an emptied draft to the 1s floor and start when Start is pressed with the editor open', async () => {
    vi.useFakeTimers();
    const { el, fixture, httpTesting, store } = await setup({ skipStable: true });
    await vi.advanceTimersByTimeAsync(0);

    click(el, 'cooking-timer-edit-button');
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();

    // Emptying every field: the clamped floor (1s) commits deterministically, and the timer runs.
    setEditInput(el, 'cooking-timer-edit-input-hours', '');
    setEditInput(el, 'cooking-timer-edit-input-minutes', '');
    setEditInput(el, 'cooking-timer-edit-input-seconds', '');
    click(el, 'cooking-timer-toggle-button');
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="cooking-timer-edit-input-hours"]')).toBeNull();
    expect(store.timers()['step-1']).toMatchObject({ remainingSeconds: 1, isRunning: true });
    expect(text(el, 'cooking-timer-countdown')).toBe('00:01');

    httpTesting.verify();
  });
});
