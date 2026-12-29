import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ZenToastService } from '@ui/toast';

import { COOKING_SESSION_STORAGE_KEY } from '../cooking-session.record';
import { AudioCueService } from '../services/audio-cue.service';
import { CookingSessionStorageService } from '../services/cooking-session-storage.service';
import { createMockCookingRecipe } from '../testing/mock-cooking-recipe';
import { CookingSessionStore } from './cooking-session.store';

describe('CookingSessionStore timer controls (edit & dismiss)', () => {
  function setup() {
    window.localStorage.removeItem(COOKING_SESSION_STORAGE_KEY);

    const unlockSpy = vi.fn();
    const chimeSpy = vi.fn();
    const cancelChimeSpy = vi.fn();

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AudioCueService,
          useValue: { unlock: unlockSpy, playChime: chimeSpy, cancelChime: cancelChimeSpy },
        },
      ],
    });

    const store = TestBed.inject(CookingSessionStore);
    const httpTesting = TestBed.inject(HttpTestingController);
    const storage = TestBed.inject(CookingSessionStorageService);
    vi.spyOn(TestBed.inject(ZenToastService), 'show');

    return { store, httpTesting, storage, unlockSpy, chimeSpy, cancelChimeSpy };
  }

  /** Loads the shared fixture and starts its step-1 timer (360s). */
  function loadWithRunningTimer(store: InstanceType<typeof CookingSessionStore>, httpTesting: HttpTestingController) {
    const recipe = createMockCookingRecipe();
    store.startSession({ recipeId: recipe.id, cookPortions: null, mode: 'fresh' });
    httpTesting.expectOne(`/api/recipes/${recipe.id}`).flush(recipe);
    store.startTimer('step-1');
  }

  afterEach(() => {
    vi.useRealTimers();
    // Specs share one jsdom environment: never leak a persisted session into the next file.
    window.localStorage.removeItem(COOKING_SESSION_STORAGE_KEY);
  });

  it('should pause a running timer and reset it to the edited duration', () => {
    vi.useFakeTimers();
    const { store, httpTesting } = setup();
    loadWithRunningTimer(store, httpTesting);

    vi.advanceTimersByTime(100_000);
    store.setTimerDuration('step-1', 754);

    const edited = store.timers()['step-1'];
    expect(edited).toMatchObject({
      totalSeconds: 754,
      remainingSeconds: 754,
      targetEndTimestampMs: null,
      isRunning: false,
      isFinished: false,
      isAcknowledged: false,
    });
    expect(store.timerRemainingSeconds(edited)).toBe(754);
    httpTesting.verify();
  });

  it('should create a paused timer entry when the step had none and preserve totalSeconds on start', () => {
    vi.useFakeTimers();
    const { store, httpTesting } = setup();
    const recipe = createMockCookingRecipe();
    store.startSession({ recipeId: recipe.id, cookPortions: null, mode: 'fresh' });
    httpTesting.expectOne(`/api/recipes/${recipe.id}`).flush(recipe);

    store.setTimerDuration('step-1', 125);
    expect(store.timers()['step-1']).toMatchObject({ totalSeconds: 125, remainingSeconds: 125, isRunning: false });

    store.startTimer('step-1');
    expect(store.timers()['step-1']).toMatchObject({ totalSeconds: 125, remainingSeconds: 125, isRunning: true });

    vi.advanceTimersByTime(125_000);
    expect(store.timers()['step-1'].isFinished).toBe(true);

    store.startTimer('step-1');
    expect(store.timers()['step-1']).toMatchObject({ totalSeconds: 125, remainingSeconds: 125, isRunning: true });
    httpTesting.verify();
  });

  it('should resurrect a finished timer, clamped, and keep the completion marks', () => {
    vi.useFakeTimers();
    const { store, httpTesting } = setup();
    loadWithRunningTimer(store, httpTesting);

    vi.advanceTimersByTime(360_000);
    expect(store.completedStepIds()).toEqual(['step-1']);

    store.setTimerDuration('step-1', 0);

    const edited = store.timers()['step-1'];
    expect(edited).toMatchObject({ totalSeconds: 1, remainingSeconds: 1, isFinished: false, isRunning: false });
    // The expiry completion survives the edit; startTimer un-marks it on the next run.
    expect(store.completedStepIds()).toEqual(['step-1']);
    httpTesting.verify();
  });

  it('should clamp the edited duration to the 86399-second cap', () => {
    vi.useFakeTimers();
    const { store, httpTesting } = setup();
    loadWithRunningTimer(store, httpTesting);

    store.setTimerDuration('step-1', 100_000);

    expect(store.timerRemainingSeconds(store.timers()['step-1'])).toBe(86_399);
    httpTesting.verify();
  });

  it('should no-op the edit on an unknown step and persist every accepted edit', () => {
    vi.useFakeTimers();
    const { store, httpTesting, storage } = setup();
    loadWithRunningTimer(store, httpTesting);

    store.setTimerDuration('ghost-step', 60);
    expect(store.timers()['ghost-step']).toBeUndefined();

    store.setTimerDuration('step-1', 90);
    const persisted = storage.read();
    expect(persisted?.timers['step-1']).toMatchObject({ totalSeconds: 90, remainingSeconds: 90 });
    httpTesting.verify();
  });

  it('should remove a finished timer on dismiss while keeping both completion marks', () => {
    vi.useFakeTimers();
    const { store, httpTesting } = setup();
    loadWithRunningTimer(store, httpTesting);

    vi.advanceTimersByTime(360_000);
    expect(store.completedStepIds()).toEqual(['step-1']);
    expect(store.autoCompletedStepIds()).toEqual(['step-1']);

    store.dismissTimer('step-1');

    expect(store.timers()['step-1']).toBeUndefined();
    expect(store.completedStepIds()).toEqual(['step-1']);
    expect(store.autoCompletedStepIds()).toEqual(['step-1']);
    expect(store.hasActiveTimers()).toBe(false);
    httpTesting.verify();
  });

  it('should no-op dismiss on running, paused, and unknown timers', () => {
    vi.useFakeTimers();
    const { store, httpTesting } = setup();
    loadWithRunningTimer(store, httpTesting);

    store.dismissTimer('step-1');
    expect(store.timers()['step-1']?.isRunning).toBe(true);

    store.pauseTimer('step-1');
    store.dismissTimer('step-1');
    expect(store.timers()['step-1']?.isRunning).toBe(false);

    store.dismissTimer('ghost-step');
    expect(store.timers()['ghost-step']).toBeUndefined();
    httpTesting.verify();
  });

  it('should let a dismissed step start a fresh timer afterwards', () => {
    vi.useFakeTimers();
    const { store, httpTesting } = setup();
    loadWithRunningTimer(store, httpTesting);

    vi.advanceTimersByTime(360_000);
    store.dismissTimer('step-1');

    store.startTimer('step-1');
    const fresh = store.timers()['step-1'];
    expect(fresh.isRunning).toBe(true);
    expect(fresh.targetEndTimestampMs).toBe(Date.now() + 360_000);

    vi.advanceTimersByTime(360_000);
    expect(store.timers()['step-1'].isFinished).toBe(true);
    httpTesting.verify();
  });

  it('should keep the expiry completion after dismissing a finished timer', () => {
    vi.useFakeTimers();
    const { store, httpTesting } = setup();
    // step-2 depends on step-1, which completes by timer expiry.
    const recipe = createMockCookingRecipe();
    store.startSession({ recipeId: recipe.id, cookPortions: null, mode: 'fresh' });
    httpTesting.expectOne(`/api/recipes/${recipe.id}`).flush(recipe);

    store.startTimer('step-1');
    vi.advanceTimersByTime(360_000);
    store.next();
    expect(store.currentStepIndex()).toBe(1);

    // Dismiss is UI cleanup: the expiry completion survives.
    store.dismissTimer('step-1');
    expect(store.completedStepIds()).toEqual(['step-1']);

    store.next();
    expect(store.currentStepIndex()).toBe(2);
    httpTesting.verify();
  });
});
