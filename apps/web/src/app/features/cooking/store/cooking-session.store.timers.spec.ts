import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ZenToastService } from '@ui/toast';

import { COOKING_SESSION_STORAGE_KEY } from '../cooking-session.record';
import { AudioCueService } from '../services/audio-cue.service';
import { CookingSessionStorageService } from '../services/cooking-session-storage.service';
import { createDependencyFreeCookingRecipe, createMockCookingRecipe } from '../testing/mock-cooking-recipe';
import { CookingSessionStore } from './cooking-session.store';

describe('CookingSessionStore step timers', () => {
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
    const toastSpy = vi.spyOn(TestBed.inject(ZenToastService), 'show');

    return { store, httpTesting, storage, toastSpy, unlockSpy, chimeSpy, cancelChimeSpy };
  }

  function loadRecipe(
    store: InstanceType<typeof CookingSessionStore>,
    httpTesting: HttpTestingController,
    recipeId: string
  ) {
    store.startSession({ recipeId, cookPortions: null, mode: 'fresh' });
    const req = httpTesting.expectOne(`/api/recipes/${recipeId}`);
    expect(req.request.method).toBe('GET');
    return req;
  }

  afterEach(() => {
    vi.useRealTimers();
    // Specs share one jsdom environment: never leak a persisted session into the next file.
    window.localStorage.removeItem(COOKING_SESSION_STORAGE_KEY);
  });

  describe('step timers', () => {
    function loadWithTimer(store: InstanceType<typeof CookingSessionStore>, httpTesting: HttpTestingController) {
      const recipe = createMockCookingRecipe();
      loadRecipe(store, httpTesting, recipe.id).flush(recipe);
      return recipe;
    }

    it('should start a timer anchored to Date.now() and tick the live countdown', () => {
      vi.useFakeTimers();
      const { store, httpTesting, unlockSpy } = setup();
      loadWithTimer(store, httpTesting);

      store.startTimer('step-1');

      const timer = store.timers()['step-1'];
      expect(timer.isRunning).toBe(true);
      expect(timer.targetEndTimestampMs).toBe(Date.now() + 360_000);
      expect(unlockSpy).toHaveBeenCalled();

      vi.advanceTimersByTime(5_000);
      expect(store.timerRemainingSeconds(store.timers()['step-1'])).toBe(355);
      httpTesting.verify();
    });

    it('should ignore starts for steps without timerSeconds and repeated starts while running', () => {
      vi.useFakeTimers();
      const { store, httpTesting } = setup();
      loadWithTimer(store, httpTesting);

      store.startTimer('step-2');
      expect(store.timers()['step-2']).toBeUndefined();

      store.startTimer('step-1');
      const firstTarget = store.timers()['step-1'].targetEndTimestampMs;
      store.startTimer('step-1');
      expect(store.timers()['step-1'].targetEndTimestampMs).toBe(firstTarget);
      httpTesting.verify();
    });

    it('should freeze remainingSeconds on pause and resume without drift under throttling', () => {
      vi.useFakeTimers();
      const { store, httpTesting } = setup();
      loadWithTimer(store, httpTesting);

      store.startTimer('step-1');
      vi.advanceTimersByTime(100_000);
      store.pauseTimer('step-1');

      const paused = store.timers()['step-1'];
      expect(paused.isRunning).toBe(false);
      expect(paused.targetEndTimestampMs).toBeNull();
      expect(paused.remainingSeconds).toBe(260);

      // Time passes while paused (tab closed, phone locked); the frozen value must not move.
      vi.advanceTimersByTime(500_000);
      expect(store.timerRemainingSeconds(store.timers()['step-1'])).toBe(260);

      store.startTimer('step-1');
      expect(store.timers()['step-1'].targetEndTimestampMs).toBe(Date.now() + 260_000);

      vi.advanceTimersByTime(260_000);
      expect(store.timers()['step-1'].isFinished).toBe(true);
      httpTesting.verify();
    });

    it('should auto-complete the step, chime once, and toast on live expiry', () => {
      vi.useFakeTimers();
      const { store, httpTesting, chimeSpy, toastSpy } = setup();
      loadWithTimer(store, httpTesting);

      store.startTimer('step-1');
      vi.advanceTimersByTime(359_000);
      expect(store.timers()['step-1'].isFinished).toBe(false);

      vi.advanceTimersByTime(1_000);
      const timer = store.timers()['step-1'];
      expect(timer.isFinished).toBe(true);
      expect(timer.isRunning).toBe(false);
      expect(timer.remainingSeconds).toBe(0);
      expect(store.completedStepIds()).toEqual(['step-1']);
      expect(store.autoCompletedStepIds()).toEqual(['step-1']);
      expect(chimeSpy).toHaveBeenCalledTimes(1);
      expect(toastSpy).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'Timer finished: Simmer sauce', variant: 'success' })
      );
      httpTesting.verify();
    });

    it('should batch simultaneous expiries into one toast and one chime', () => {
      vi.useFakeTimers();
      const { store, httpTesting, chimeSpy, toastSpy } = setup();
      const recipe = createMockCookingRecipe({
        steps: [
          {
            id: 'step-1',
            order: 0,
            label: 'Simmer sauce',
            stepText: 'Simmer the sauce.',
            timerSeconds: 60,
            isBackground: true,
            ingredientIds: [],
          },
          {
            id: 'step-2',
            order: 1,
            label: 'Set eggs',
            stepText: 'Crack the eggs.',
            timerSeconds: 60,
            isBackground: false,
            ingredientIds: [],
          },
        ],
      });
      loadRecipe(store, httpTesting, recipe.id).flush(recipe);

      store.startTimer('step-1');
      store.startTimer('step-2');
      vi.advanceTimersByTime(60_000);

      expect(store.timers()['step-1'].isFinished).toBe(true);
      expect(store.timers()['step-2'].isFinished).toBe(true);
      expect(chimeSpy).toHaveBeenCalledTimes(1);
      expect(toastSpy).toHaveBeenCalledTimes(1);
      expect(toastSpy).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'Timers finished: Simmer sauce and Set eggs', variant: 'success' })
      );
      httpTesting.verify();
    });

    it('should skip the chime on expiry while muted but still toast', () => {
      vi.useFakeTimers();
      const { store, httpTesting, chimeSpy, toastSpy } = setup();
      loadWithTimer(store, httpTesting);

      store.toggleMute();
      expect(store.isMuted()).toBe(true);

      store.startTimer('step-1');
      vi.advanceTimersByTime(360_000);

      expect(store.timers()['step-1'].isFinished).toBe(true);
      expect(chimeSpy).not.toHaveBeenCalled();
      expect(toastSpy).toHaveBeenCalledTimes(1);
      httpTesting.verify();
    });

    it('should cancel a sounding chime the moment the cook mutes', () => {
      const { store, httpTesting, cancelChimeSpy } = setup();
      loadWithTimer(store, httpTesting);

      store.toggleMute();
      expect(cancelChimeSpy).toHaveBeenCalledTimes(1);

      // Unmuting must not cancel anything.
      store.toggleMute();
      expect(cancelChimeSpy).toHaveBeenCalledTimes(1);
      httpTesting.verify();
    });

    it('should un-mark completion on Reset only for timer-expiry completion', () => {
      vi.useFakeTimers();
      const { store, httpTesting } = setup();
      // Dependency-free fixture: the Reset scenario advances past step-2, which the 3C
      // preview gate would otherwise hold while step-1's expiry completion is un-marked.
      const recipe = createDependencyFreeCookingRecipe();
      loadRecipe(store, httpTesting, recipe.id).flush(recipe);

      // step-1 completes by expiry, then Reset restores the step and un-marks completion.
      store.startTimer('step-1');
      vi.advanceTimersByTime(360_000);
      expect(store.completedStepIds()).toEqual(['step-1']);

      store.resetTimer('step-1');
      expect(store.timers()['step-1']).toBeUndefined();
      expect(store.completedStepIds()).toEqual([]);
      expect(store.autoCompletedStepIds()).toEqual([]);

      // step-2 completed by Next (no timer): Reset must not un-mark it.
      store.next();
      store.next();
      expect(store.completedStepIds()).toEqual(['step-2']);
      store.resetTimer('step-2');
      expect(store.completedStepIds()).toEqual(['step-2']);
      httpTesting.verify();
    });

    it('should un-mark the expiry completion when restarting a finished timer', () => {
      vi.useFakeTimers();
      const { store, httpTesting } = setup();
      loadWithTimer(store, httpTesting);

      store.startTimer('step-1');
      vi.advanceTimersByTime(360_000);
      expect(store.completedStepIds()).toEqual(['step-1']);
      expect(store.autoCompletedStepIds()).toEqual(['step-1']);

      // A fresh round must not leave the step checked while its timer runs again.
      store.startTimer('step-1');
      expect(store.timers()['step-1'].isRunning).toBe(true);
      expect(store.completedStepIds()).toEqual([]);
      expect(store.autoCompletedStepIds()).toEqual([]);
      httpTesting.verify();
    });

    it('should acknowledge a finished timer, clearing the active-timer highlight', () => {
      vi.useFakeTimers();
      const { store, httpTesting } = setup();
      loadWithTimer(store, httpTesting);

      store.startTimer('step-1');
      expect(store.hasActiveTimers()).toBe(true);

      vi.advanceTimersByTime(360_000);
      expect(store.hasActiveTimers()).toBe(true);

      store.acknowledgeTimer('step-1');
      expect(store.timers()['step-1'].isAcknowledged).toBe(true);
      expect(store.hasActiveTimers()).toBe(false);
      httpTesting.verify();
    });

    it('should keep hasActiveTimers false for paused timers', () => {
      vi.useFakeTimers();
      const { store, httpTesting } = setup();
      loadWithTimer(store, httpTesting);

      store.startTimer('step-1');
      store.pauseTimer('step-1');
      expect(store.hasActiveTimers()).toBe(false);
      httpTesting.verify();
    });

    it('should process expiries as soon as the tab becomes visible again', () => {
      vi.useFakeTimers();
      const { store, httpTesting, chimeSpy } = setup();
      loadWithTimer(store, httpTesting);

      store.startTimer('step-1');
      // A hidden tab throttles the interval: the clock passes the expiry without a tick firing.
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      vi.setSystemTime(Date.now() + 400_000);
      document.dispatchEvent(new Event('visibilitychange'));
      expect(chimeSpy).not.toHaveBeenCalled();

      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));

      expect(chimeSpy).toHaveBeenCalledTimes(1);
      expect(store.timers()['step-1'].isFinished).toBe(true);
      expect(store.completedStepIds()).toEqual(['step-1']);
      httpTesting.verify();
    });

    it('should shift a running timer target by the delta', () => {
      vi.useFakeTimers();
      const { store, httpTesting } = setup();
      loadWithTimer(store, httpTesting);

      store.startTimer('step-1');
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
      loadWithTimer(store, httpTesting);

      store.startTimer('step-1');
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
      loadWithTimer(store, httpTesting);

      store.startTimer('step-1');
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
      loadWithTimer(store, httpTesting);

      store.startTimer('step-1');
      vi.advanceTimersByTime(270_000);
      expect(store.timerRemainingSeconds(store.timers()['step-1'])).toBe(90);

      store.adjustTimer('step-1', -60);
      expect(store.timerRemainingSeconds(store.timers()['step-1'])).toBe(30);

      // At exactly 60s remaining the -1 min adjustment is rejected outright.
      vi.advanceTimersByTime(30_000);
      expect(store.timerRemainingSeconds(store.timers()['step-1'])).toBe(0);

      // Re-anchor with a fresh round to exercise the ≤60s rejection on a live countdown.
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
      loadWithTimer(store, httpTesting);

      store.startTimer('step-1');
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
      loadRecipe(store, httpTesting, recipe.id).flush(recipe);

      store.startTimer('step-1');
      store.adjustTimer('step-1', 10 * 3600);

      expect(store.timerRemainingSeconds(store.timers()['step-1'])).toBe(5 * 3600);
      httpTesting.verify();
    });

    it('should remove a finished timer on dismiss while keeping both completion marks', () => {
      vi.useFakeTimers();
      const { store, httpTesting } = setup();
      loadWithTimer(store, httpTesting);

      store.startTimer('step-1');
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
      loadWithTimer(store, httpTesting);

      store.startTimer('step-1');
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
      loadWithTimer(store, httpTesting);

      store.startTimer('step-1');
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
      loadRecipe(store, httpTesting, recipe.id).flush(recipe);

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
});
