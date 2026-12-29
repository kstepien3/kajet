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

describe('CookingSessionStore shell-bootstrap hydration', () => {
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

    return { store, httpTesting, storage, toastSpy, chimeSpy };
  }

  afterEach(() => {
    vi.useRealTimers();
    // Specs share one jsdom environment: never leak a persisted session into the next file.
    window.localStorage.removeItem(COOKING_SESSION_STORAGE_KEY);
  });

  it('should hydrate the persisted session through the resume path when the shell initializes', () => {
    const { store, httpTesting, storage } = setup();
    const recipe = createMockCookingRecipe();

    expect(store.hasActiveSession()).toBe(false);
    storage.write(
      storedSession({
        cookPortions: 3,
        currentStepIndex: 1,
        completedStepIds: ['step-1'],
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

    store.hydratePersistedSession();
    httpTesting.expectOne(`/api/recipes/${recipe.id}`).flush(recipe);

    expect(store.recipe()).toEqual(recipe);
    expect(store.cookPortions()).toBe(3);
    expect(store.currentStepIndex()).toBe(1);
    expect(store.completedStepIds()).toEqual(['step-1']);
    expect(store.timers()['step-1'].isRunning).toBe(true);
    expect(store.hasActiveSession()).toBe(true);
    httpTesting.verify();
  });

  it('should finish overdue timers silently with a toast and no chime when hydrating', () => {
    const { store, httpTesting, storage, toastSpy, chimeSpy } = setup();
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

    store.hydratePersistedSession();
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

  it('should keep storage and leave no active session when the hydration fetch fails', () => {
    const { store, httpTesting, storage } = setup();
    const recipe = createMockCookingRecipe();
    const stored = storedSession();

    storage.write(stored);

    store.hydratePersistedSession();
    httpTesting
      .expectOne(`/api/recipes/${recipe.id}`)
      .flush({ message: 'Service unavailable' }, { status: 503, statusText: 'Service Unavailable' });

    // A non-404 failure keeps the stored session untouched; the banner simply never shows.
    expect(storage.read()).toEqual(stored);
    expect(store.recipe()).toBeNull();
    expect(store.hasActiveSession()).toBe(false);
    httpTesting.verify();
  });

  it('should clear the stale persisted session when the hydrated recipe 404s', () => {
    const { store, httpTesting, storage } = setup();
    const recipe = createMockCookingRecipe();

    storage.write(storedSession({ activeRecipeId: recipe.id }));

    store.hydratePersistedSession();
    httpTesting
      .expectOne(`/api/recipes/${recipe.id}`)
      .flush({ message: 'Recipe not found' }, { status: 404, statusText: 'Not Found' });

    expect(storage.read()).toBeNull();
    expect(store.recipe()).toBeNull();
    expect(store.hasActiveSession()).toBe(false);
    httpTesting.verify();
  });

  it('should not call the API when no session is stored', () => {
    const { store, httpTesting } = setup();

    store.hydratePersistedSession();

    expect(store.recipe()).toBeNull();
    expect(store.hasActiveSession()).toBe(false);
    httpTesting.verify();
  });

  it('should not hydrate twice when the shell re-initializes', () => {
    const { store, httpTesting, storage } = setup();
    const recipe = createMockCookingRecipe();

    storage.write(storedSession());

    store.hydratePersistedSession();
    httpTesting.expectOne(`/api/recipes/${recipe.id}`).flush(recipe);

    // A shell remount after a successful hydration must not resume the session a second time.
    store.hydratePersistedSession();
    httpTesting.verify();

    expect(store.hasActiveSession()).toBe(true);
  });

  it('should not retry hydration after a failed fetch on a later shell init', () => {
    const { store, httpTesting, storage } = setup();
    const recipe = createMockCookingRecipe();

    storage.write(storedSession());

    store.hydratePersistedSession();
    httpTesting
      .expectOne(`/api/recipes/${recipe.id}`)
      .flush({ message: 'Service unavailable' }, { status: 503, statusText: 'Service Unavailable' });

    // One attempt per page load: a later shell mount leaves the untouched storage alone.
    store.hydratePersistedSession();
    httpTesting.verify();

    expect(storage.read()).not.toBeNull();
    expect(store.hasActiveSession()).toBe(false);
  });

  it('should not resurrect a remotely cleared session', () => {
    const { store, httpTesting, storage } = setup();

    storage.write(storedSession());
    // Another tab cleared the session: the record is gone and the clear event already propagated.
    window.localStorage.removeItem(COOKING_SESSION_STORAGE_KEY);
    window.dispatchEvent(new StorageEvent('storage', { key: COOKING_SESSION_STORAGE_KEY, newValue: null }));

    store.hydratePersistedSession();

    expect(store.recipe()).toBeNull();
    expect(store.hasActiveSession()).toBe(false);
    httpTesting.verify();
  });

  it('should not hydrate while a launch is already in flight', () => {
    const { store, httpTesting, storage } = setup();
    const recipe = createMockCookingRecipe();

    storage.write(storedSession());
    store.startSession({ recipeId: recipe.id, cookPortions: null, mode: 'resume' });

    // The in-flight launch already covers the stored session; hydration must not queue a second fetch.
    store.hydratePersistedSession();
    httpTesting.expectOne(`/api/recipes/${recipe.id}`).flush(recipe);
    httpTesting.verify();

    expect(store.hasActiveSession()).toBe(true);
  });
});
