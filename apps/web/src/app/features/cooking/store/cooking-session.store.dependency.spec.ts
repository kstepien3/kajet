import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ZenToastService } from '@ui/toast';

import { COOKING_SESSION_STORAGE_KEY } from '../cooking-session.record';
import type { PersistedCookingSession } from '../cooking-session.types';
import { AudioCueService } from '../services/audio-cue.service';
import { CookingSessionStorageService } from '../services/cooking-session-storage.service';
import { storedSession } from '../testing/cooking-session.fixture';
import { createMockCookingRecipe } from '../testing/mock-cooking-recipe';
import { CookingSessionStore } from './cooking-session.store';

describe('CookingSessionStore step dependencies', () => {
  function setup() {
    window.localStorage.removeItem(COOKING_SESSION_STORAGE_KEY);

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AudioCueService, useValue: { unlock: vi.fn(), playChime: vi.fn(), cancelChime: vi.fn() } },
      ],
    });

    const store = TestBed.inject(CookingSessionStore);
    const httpTesting = TestBed.inject(HttpTestingController);
    const storage = TestBed.inject(CookingSessionStorageService);
    vi.spyOn(TestBed.inject(ZenToastService), 'show');

    return { store, httpTesting, storage };
  }

  /** Loads the shared fixture and parks the cook on step-2, whose `dependsOnStepId` (step-1) is incomplete. */
  function loadOnDependentStep(store: InstanceType<typeof CookingSessionStore>, httpTesting: HttpTestingController) {
    const recipe = createMockCookingRecipe();
    store.startSession({ recipeId: recipe.id, cookPortions: null, mode: 'fresh' });
    httpTesting.expectOne(`/api/recipes/${recipe.id}`).flush(recipe);
    // step-1 carries timerSeconds: Next skips its completion mark, so step-2's dependency stays open.
    store.next();
    expect(store.currentStepIndex()).toBe(1);
    return recipe;
  }

  afterEach(() => {
    vi.useRealTimers();
    // Specs share one jsdom environment: never leak a persisted session into the next file.
    window.localStorage.removeItem(COOKING_SESSION_STORAGE_KEY);
  });

  it('should navigate freely past an incomplete dependency in every direction', () => {
    const { store, httpTesting } = setup();
    loadOnDependentStep(store, httpTesting);

    // The dependency never blocks navigation: Next reaches the last step, Previous and goToStep move freely.
    store.next();
    expect(store.currentStepIndex()).toBe(2);
    // Auto-complete-on-leave semantics are unchanged: step-2 (no timer) completes as it is left behind.
    expect(store.completedStepIds()).toEqual(['step-2']);

    store.previous();
    expect(store.currentStepIndex()).toBe(1);
    store.goToStep(0);
    expect(store.currentStepIndex()).toBe(0);
    httpTesting.verify();
  });

  it('should expose no banner data while the current step has no open dependency', () => {
    const { store, httpTesting } = setup();
    const recipe = createMockCookingRecipe();
    store.startSession({ recipeId: recipe.id, cookPortions: null, mode: 'fresh' });
    httpTesting.expectOne(`/api/recipes/${recipe.id}`).flush(recipe);

    // step-1 has no dependency and step-3 has none either; only step-2 carries one.
    expect(store.dependencyBanner()).toBeNull();
    store.goToStep(2);
    expect(store.dependencyBanner()).toBeNull();
    httpTesting.verify();
  });

  it('should expose banner data naming the dependency step and tick its countdown live while the timer runs', () => {
    vi.useFakeTimers();
    const { store, httpTesting } = setup();
    loadOnDependentStep(store, httpTesting);

    // The dependency step has no timer entry yet: the banner names it without a countdown.
    expect(store.dependencyBanner()).toEqual({
      dependencyStepId: 'step-1',
      dependencyStepIndex: 0,
      dependencyStepNumber: 1,
      remainingSeconds: null,
    });

    store.startTimer('step-1');
    expect(store.dependencyBanner()?.remainingSeconds).toBe(360);

    // The banner countdown rides the store's nowMs tick.
    vi.advanceTimersByTime(5_000);
    expect(store.dependencyBanner()?.remainingSeconds).toBe(355);
    httpTesting.verify();
  });

  it('should freeze the banner countdown on pause and clear the banner once the dependency step completes', () => {
    vi.useFakeTimers();
    const { store, httpTesting } = setup();
    loadOnDependentStep(store, httpTesting);

    store.startTimer('step-1');
    vi.advanceTimersByTime(60_000);
    store.pauseTimer('step-1');
    expect(store.dependencyBanner()?.remainingSeconds).toBe(300);

    // A paused dependency step keeps its frozen countdown instead of ticking on.
    vi.advanceTimersByTime(120_000);
    expect(store.dependencyBanner()?.remainingSeconds).toBe(300);

    // Expiry completes the dependency step, which releases the banner entirely.
    store.startTimer('step-1');
    vi.advanceTimersByTime(300_000);
    expect(store.completedStepIds()).toEqual(['step-1']);
    expect(store.dependencyBanner()).toBeNull();
    httpTesting.verify();
  });

  it('should trigger forward-entry confirmation only while the dependency timer is actively running', () => {
    vi.useFakeTimers();
    const { store, httpTesting } = setup();
    loadOnDependentStep(store, httpTesting);

    // No timer entry: forward entry never prompts.
    expect(store.dependencyPromptForStep(1)).toBeNull();

    store.startTimer('step-1');
    expect(store.dependencyPromptForStep(1)).toEqual({
      dependencyStepId: 'step-1',
      dependencyStepIndex: 0,
      dependencyStepNumber: 1,
      remainingSeconds: 360,
      targetStepId: 'step-2',
      targetStepNumber: 2,
    });

    // Paused and finished dependency timers never prompt.
    store.pauseTimer('step-1');
    expect(store.dependencyPromptForStep(1)).toBeNull();
    store.startTimer('step-1');
    vi.advanceTimersByTime(360_000);
    expect(store.dependencyPromptForStep(1)).toBeNull();

    // Steps without a dependency never prompt either.
    store.startTimer('step-1');
    expect(store.dependencyPromptForStep(0)).toBeNull();
    expect(store.dependencyPromptForStep(2)).toBeNull();
    httpTesting.verify();
  });

  it('should acknowledge a dependency, persist it with the session, and restore it across a reload', () => {
    vi.useFakeTimers();
    const { store, httpTesting, storage } = setup();
    const recipe = loadOnDependentStep(store, httpTesting);

    store.startTimer('step-1');
    expect(store.dependencyPromptForStep(1)).not.toBeNull();

    store.acknowledgeDependency('step-2');
    expect(store.acknowledgedDependencyStepIds()).toEqual(['step-2']);
    expect(store.dependencyPromptForStep(1)).toBeNull();
    expect(storage.read()?.acknowledgedDependencyStepIds).toEqual(['step-2']);

    // Simulated reload: the persisted record is the only carrier, and the resume path restores it.
    const stored: PersistedCookingSession | null = storage.read();
    if (!stored) throw new Error('expected a persisted session');
    store.clearSession();
    storage.write(stored);

    store.startSession({ recipeId: recipe.id, cookPortions: null, mode: 'resume' });
    httpTesting.expectOne(`/api/recipes/${recipe.id}`).flush(recipe);

    expect(store.acknowledgedDependencyStepIds()).toEqual(['step-2']);
    // A still-running dependency timer no longer re-nags an acknowledged dependency.
    expect(store.dependencyPromptForStep(1)).toBeNull();
    httpTesting.verify();
  });

  it('should drop acknowledged ids whose steps vanished from the recipe', () => {
    const { store, httpTesting, storage } = setup();
    const recipe = createMockCookingRecipe();
    storage.write(storedSession({ acknowledgedDependencyStepIds: ['step-2', 'ghost-step'] }));

    store.startSession({ recipeId: recipe.id, cookPortions: null, mode: 'resume' });
    httpTesting.expectOne(`/api/recipes/${recipe.id}`).flush(recipe);

    expect(store.acknowledgedDependencyStepIds()).toEqual(['step-2']);
    httpTesting.verify();
  });

  it('should reset acknowledgments on a fresh launch and on clearSession', () => {
    const { store, httpTesting } = setup();
    const recipe = loadOnDependentStep(store, httpTesting);

    store.acknowledgeDependency('step-2');
    expect(store.acknowledgedDependencyStepIds()).toEqual(['step-2']);

    store.startSession({ recipeId: recipe.id, cookPortions: null, mode: 'fresh' });
    httpTesting.expectOne(`/api/recipes/${recipe.id}`).flush(recipe);
    expect(store.acknowledgedDependencyStepIds()).toEqual([]);

    store.acknowledgeDependency('step-2');
    store.clearSession();
    expect(store.acknowledgedDependencyStepIds()).toEqual([]);
    httpTesting.verify();
  });
});
