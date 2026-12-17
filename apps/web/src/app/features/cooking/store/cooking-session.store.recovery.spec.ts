import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ZenToastService } from '@ui/toast';

import { COOKING_SESSION_STORAGE_KEY } from '../cooking-session.record';
import { AudioCueService } from '../services/audio-cue.service';
import { CookingSessionStorageService } from '../services/cooking-session-storage.service';
import { storedSession } from '../testing/cooking-session.fixture';
import { createMockCookingRecipe } from '../testing/mock-cooking-recipe';
import { CookingSessionStore } from './cooking-session.store';

describe('CookingSessionStore session persistence & recovery', () => {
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

  afterEach(() => {
    vi.useRealTimers();
    // Specs share one jsdom environment: never leak a persisted session into the next file.
    window.localStorage.removeItem(COOKING_SESSION_STORAGE_KEY);
  });

  it('should restore a persisted session for the same recipe on resume', () => {
    vi.useFakeTimers();
    const { store, httpTesting, storage } = setup();
    const recipe = createMockCookingRecipe();

    storage.write(
      storedSession({
        cookPortions: 3,
        currentStepIndex: 1,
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

    store.startSession({ recipeId: '33333333-3333-4333-8333-333333333333', cookPortions: null, mode: 'fresh' });
    httpTesting
      .expectOne('/api/recipes/33333333-3333-4333-8333-333333333333')
      .flush({ message: 'Recipe not found' }, { status: 404, statusText: 'Not Found' });

    expect(storage.read()?.activeRecipeId).toBe(other.id);
    httpTesting.verify();
  });

  it('should drop a stored session with active timers before a fresh launch fetch', () => {
    const { store, httpTesting, storage } = setup();
    const recipe = createMockCookingRecipe();

    storage.write(
      storedSession({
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

    store.startSession({ recipeId: recipe.id, cookPortions: null, mode: 'fresh' });
    // The timers the cook agreed to discard are gone from storage the moment the launch commits...
    expect(storage.read()).toBeNull();

    // ...and stay gone when the fetch fails: a 5xx must not resurrect them.
    httpTesting
      .expectOne(`/api/recipes/${recipe.id}`)
      .flush({ message: 'Service unavailable' }, { status: 503, statusText: 'Service Unavailable' });
    expect(storage.read()).toBeNull();
    httpTesting.verify();
  });

  it('should keep an idle stored session when a fresh launch fetch fails', () => {
    const { store, httpTesting, storage } = setup();
    const recipe = createMockCookingRecipe();
    const other = createMockCookingRecipe({ id: '44444444-4444-4444-8444-444444444444' });
    const idle = storedSession({ activeRecipeId: other.id, currentStepIndex: 1 });

    storage.write(idle);

    store.startSession({ recipeId: recipe.id, cookPortions: null, mode: 'fresh' });
    httpTesting
      .expectOne(`/api/recipes/${recipe.id}`)
      .flush({ message: 'Service unavailable' }, { status: 503, statusText: 'Service Unavailable' });

    // Forgiveness: an idle other-recipe session survives a failed load (no timers to discard).
    expect(storage.read()).toEqual(idle);
    httpTesting.verify();
  });

  it('should reset in-memory timers when resuming a session fails so error exits never prompt', () => {
    const { store, httpTesting, storage } = setup();
    const recipe = createMockCookingRecipe();
    const active = storedSession({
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
    });
    storage.write(active);

    store.startSession({ recipeId: recipe.id, cookPortions: null, mode: 'resume' });
    httpTesting
      .expectOne(`/api/recipes/${recipe.id}`)
      .flush({ message: 'Service unavailable' }, { status: 503, statusText: 'Service Unavailable' });

    expect(store.timers()).toEqual({});
    expect(store.hasActiveTimers()).toBe(false);
    expect(storage.read()).toEqual(active);
    httpTesting.verify();
  });
});
