import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ZenToastService } from '@ui/toast';

import { COOKING_SESSION_STORAGE_KEY } from '../cooking-session.record';
import type { PersistedCookingSession } from '../cooking-session.types';
import { AudioCueService } from '../services/audio-cue.service';
import { CookingSessionStorageService } from '../services/cooking-session-storage.service';
import { createMockCookingRecipe } from '../testing/mock-cooking-recipe';
import { CookingSessionStore } from './cooking-session.store';

describe('CookingSessionStore step timers & session recovery', () => {
  function setup() {
    window.localStorage.removeItem(COOKING_SESSION_STORAGE_KEY);

    const unlockSpy = vi.fn();
    const chimeSpy = vi.fn();

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AudioCueService, useValue: { unlock: unlockSpy, playChime: chimeSpy } },
      ],
    });

    const store = TestBed.inject(CookingSessionStore);
    const httpTesting = TestBed.inject(HttpTestingController);
    const storage = TestBed.inject(CookingSessionStorageService);
    const toastSpy = vi.spyOn(TestBed.inject(ZenToastService), 'show');

    return { store, httpTesting, storage, toastSpy, unlockSpy, chimeSpy };
  }

  function loadRecipe(
    store: InstanceType<typeof CookingSessionStore>,
    httpTesting: HttpTestingController,
    recipeId: string
  ) {
    store.startSession({ recipeId, cookPortions: null });
    const req = httpTesting.expectOne(`/api/recipes/${recipeId}`);
    expect(req.request.method).toBe('GET');
    return req;
  }

  function storedSession(overrides: Partial<PersistedCookingSession> = {}): PersistedCookingSession {
    return {
      version: 1,
      activeRecipeId: '33333333-3333-4333-8333-333333333333',
      cookPortions: 2,
      currentStepIndex: 0,
      returnStepIndex: null,
      completedStepIds: [],
      autoCompletedStepIds: [],
      timers: {},
      isMuted: false,
      ...overrides,
    };
  }

  afterEach(() => {
    vi.useRealTimers();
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

    it('should un-mark completion on Reset only for timer-expiry completion', () => {
      vi.useFakeTimers();
      const { store, httpTesting } = setup();
      loadWithTimer(store, httpTesting);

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
  });

  describe('session persistence & recovery', () => {
    it('should restore a persisted session for the same recipe on resume', () => {
      vi.useFakeTimers();
      const { store, httpTesting, storage } = setup();
      const recipe = createMockCookingRecipe();

      storage.write(
        storedSession({
          cookPortions: 3,
          currentStepIndex: 1,
          returnStepIndex: 0,
          isMuted: true,
          timers: {
            'step-1': {
              stepId: 'step-1',
              totalSeconds: 360,
              remainingSeconds: 300,
              targetEndTimestampMs: Date.now() + 300_000,
              isRunning: true,
              isFinished: false,
              isAcknowledged: false,
            },
          },
        })
      );

      store.startSession({ recipeId: recipe.id, cookPortions: null, mode: 'resume' });
      httpTesting.expectOne(`/api/recipes/${recipe.id}`).flush(recipe);

      expect(store.cookPortions()).toBe(3);
      expect(store.currentStepIndex()).toBe(1);
      expect(store.returnStepIndex()).toBe(0);
      expect(store.isMuted()).toBe(true);
      expect(store.timers()['step-1'].isRunning).toBe(true);

      // The restored timer keeps ticking toward its original target.
      vi.advanceTimersByTime(300_000);
      expect(store.timers()['step-1'].isFinished).toBe(true);
      expect(store.completedStepIds()).toEqual(['step-1']);
      httpTesting.verify();
    });

    it('should update cookPortions in place when a resume launch brings different portions', () => {
      const { store, httpTesting, storage } = setup();
      const recipe = createMockCookingRecipe();

      storage.write(storedSession({ cookPortions: 3, currentStepIndex: 1 }));

      store.startSession({ recipeId: recipe.id, cookPortions: 4, mode: 'resume' });
      httpTesting.expectOne(`/api/recipes/${recipe.id}`).flush(recipe);

      // The launch portions replace the stored ones; progress is kept.
      expect(store.cookPortions()).toBe(4);
      expect(store.currentStepIndex()).toBe(1);
      httpTesting.verify();
    });

    it('should silently finish overdue timers on reload recovery without replaying a chime', () => {
      vi.useFakeTimers();
      const { store, httpTesting, storage, chimeSpy, toastSpy } = setup();
      const recipe = createMockCookingRecipe();

      storage.write(
        storedSession({
          timers: {
            'step-1': {
              stepId: 'step-1',
              totalSeconds: 360,
              remainingSeconds: 0,
              targetEndTimestampMs: Date.now() - 30_000,
              isRunning: true,
              isFinished: false,
              isAcknowledged: false,
            },
          },
        })
      );

      store.startSession({ recipeId: recipe.id, cookPortions: null, mode: 'resume' });
      httpTesting.expectOne(`/api/recipes/${recipe.id}`).flush(recipe);

      const timer = store.timers()['step-1'];
      expect(timer.isFinished).toBe(true);
      expect(timer.isRunning).toBe(false);
      expect(store.completedStepIds()).toEqual(['step-1']);
      expect(store.autoCompletedStepIds()).toEqual(['step-1']);
      expect(chimeSpy).not.toHaveBeenCalled();
      expect(toastSpy).toHaveBeenCalledTimes(1);
      httpTesting.verify();
    });

    it('should drop restored timers whose steps vanished from the recipe', () => {
      vi.useFakeTimers();
      const { store, httpTesting, storage } = setup();
      const recipe = createMockCookingRecipe();

      storage.write(
        storedSession({
          currentStepIndex: 5,
          returnStepIndex: 4,
          completedStepIds: ['step-1', 'ghost-step'],
          timers: {
            'ghost-step': {
              stepId: 'ghost-step',
              totalSeconds: 60,
              remainingSeconds: 60,
              targetEndTimestampMs: null,
              isRunning: false,
              isFinished: false,
              isAcknowledged: false,
            },
          },
        })
      );

      store.startSession({ recipeId: recipe.id, cookPortions: null, mode: 'resume' });
      httpTesting.expectOne(`/api/recipes/${recipe.id}`).flush(recipe);

      expect(store.timers()).toEqual({});
      expect(store.completedStepIds()).toEqual(['step-1']);
      expect(store.currentStepIndex()).toBe(2);
      expect(store.returnStepIndex()).toBe(2);
      httpTesting.verify();
    });

    it('should clear the stale persisted session when the recipe 404s', () => {
      const { store, httpTesting, storage } = setup();
      const recipe = createMockCookingRecipe();

      storage.write(storedSession({ activeRecipeId: recipe.id }));

      store.startSession({ recipeId: recipe.id, cookPortions: null, mode: 'resume' });
      httpTesting
        .expectOne(`/api/recipes/${recipe.id}`)
        .flush({ message: 'Recipe not found' }, { status: 404, statusText: 'Not Found' });

      expect(storage.read()).toBeNull();
      expect(store.isRecipeMissing()).toBe(true);
      httpTesting.verify();
    });

    it('should keep another recipe session when this recipe 404s', () => {
      const { store, httpTesting, storage } = setup();
      const other = createMockCookingRecipe({ id: '44444444-4444-4444-8444-444444444444' });

      storage.write(storedSession({ activeRecipeId: other.id }));

      store.startSession({ recipeId: '33333333-3333-4333-8333-333333333333', cookPortions: null });
      httpTesting
        .expectOne('/api/recipes/33333333-3333-4333-8333-333333333333')
        .flush({ message: 'Recipe not found' }, { status: 404, statusText: 'Not Found' });

      expect(storage.read()?.activeRecipeId).toBe(other.id);
      httpTesting.verify();
    });
  });
});
