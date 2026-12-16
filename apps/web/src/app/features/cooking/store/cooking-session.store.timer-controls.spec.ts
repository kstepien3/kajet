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

describe('CookingSessionStore timer controls (adjust & dismiss)', () => {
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

  it('should shift a running timer target by the delta', () => {
    vi.useFakeTimers();
    const { store, httpTesting } = setup();
    loadWithRunningTimer(store, httpTesting);

    vi.advanceTimersByTime(100_000);
    store.adjustTimer('step-1', 60);

    const shifted = store.timers()['step-1'];
    expect(shifted.targetEndTimestampMs).toBe(Date.now() + 320_000);
    expect(store.timerRemainingSeconds(shifted)).toBe(320);

    store.adjustTimer('step-1', -30);
    expect(store.timers()['step-1'].targetEndTimestampMs).toBe(Date.now() + 290_000);
    httpTesting.verify();
  });

  it('should shift the frozen remaining of a paused timer', () => {
    vi.useFakeTimers();
    const { store, httpTesting } = setup();
    loadWithRunningTimer(store, httpTesting);

    vi.advanceTimersByTime(100_000);
    store.pauseTimer('step-1');
    store.adjustTimer('step-1', -60);

    const shifted = store.timers()['step-1'];
    expect(shifted.isRunning).toBe(false);
    expect(shifted.targetEndTimestampMs).toBeNull();
    expect(shifted.remainingSeconds).toBe(200);
    httpTesting.verify();
  });

  it('should no-op adjustments on finished and unknown timers', () => {
    vi.useFakeTimers();
    const { store, httpTesting } = setup();
    loadWithRunningTimer(store, httpTesting);

    vi.advanceTimersByTime(360_000);
    expect(store.timers()['step-1'].isFinished).toBe(true);

    store.adjustTimer('step-1', 60);
    expect(store.timers()['step-1'].remainingSeconds).toBe(0);
    expect(store.timers()['step-1'].isFinished).toBe(true);

    store.adjustTimer('ghost-step', 60);
    expect(store.timers()['ghost-step']).toBeUndefined();
    httpTesting.verify();
  });

  it('should apply a negative delta above 60s remaining but reject it at 60s or below', () => {
    vi.useFakeTimers();
    const { store, httpTesting } = setup();
    loadWithRunningTimer(store, httpTesting);

    vi.advanceTimersByTime(270_000);
    expect(store.timerRemainingSeconds(store.timers()['step-1'])).toBe(90);

    store.adjustTimer('step-1', -60);
    expect(store.timerRemainingSeconds(store.timers()['step-1'])).toBe(30);

    // At exactly 60s remaining the -1 min adjustment is rejected outright.
    vi.advanceTimersByTime(30_000);
    expect(store.timers()['step-1'].isFinished).toBe(true);
    store.resetTimer('step-1');
    store.startTimer('step-1');
    vi.advanceTimersByTime(300_000);
    expect(store.timerRemainingSeconds(store.timers()['step-1'])).toBe(60);
    const frozenTarget = store.timers()['step-1'].targetEndTimestampMs;
    store.adjustTimer('step-1', -60);
    expect(store.timers()['step-1'].targetEndTimestampMs).toBe(frozenTarget);
    httpTesting.verify();
  });

  it('should cap the adjusted remaining at four hours for a short step', () => {
    vi.useFakeTimers();
    const { store, httpTesting } = setup();
    loadWithRunningTimer(store, httpTesting);

    store.adjustTimer('step-1', 10 * 3600);

    expect(store.timerRemainingSeconds(store.timers()['step-1'])).toBe(4 * 3600);
    httpTesting.verify();
  });

  it('should cap the adjusted remaining at a step timer longer than four hours', () => {
    vi.useFakeTimers();
    const { store, httpTesting } = setup();
    const recipe = createMockCookingRecipe({
      steps: [
        {
          id: 'step-1',
          order: 0,
          label: 'Braise',
          stepText: 'Braise until tender.',
          timerSeconds: 5 * 3600,
          isBackground: true,
          ingredientIds: [],
        },
      ],
    });
    store.startSession({ recipeId: recipe.id, cookPortions: null, mode: 'fresh' });
    httpTesting.expectOne(`/api/recipes/${recipe.id}`).flush(recipe);

    store.startTimer('step-1');
    store.adjustTimer('step-1', 10 * 3600);

    expect(store.timerRemainingSeconds(store.timers()['step-1'])).toBe(5 * 3600);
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

  it('should keep the dependency gate per the completion state after dismissing a finished timer', () => {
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

    // Dismiss is UI cleanup: the expiry completion survives, so the gate stays released.
    store.dismissTimer('step-1');
    expect(store.completedStepIds()).toEqual(['step-1']);

    store.next();
    expect(store.currentStepIndex()).toBe(2);
    expect(store.isPreviewingNext()).toBe(false);
    httpTesting.verify();
  });
});
