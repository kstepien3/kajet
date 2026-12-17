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

describe('CookingSessionStore', () => {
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

  it('should load the recipe via GET /api/recipes/:id and expose steps sorted by order', () => {
    const { store, httpTesting } = setup();
    const scrambled = createMockCookingRecipe({
      steps: [
        { id: 'step-3', order: 2, stepText: 'Serve hot with crusty bread.', isBackground: false, ingredientIds: [] },
        {
          id: 'step-1',
          order: 0,
          label: 'Simmer sauce',
          stepText: 'Warm the oil.',
          isBackground: false,
          ingredientIds: [],
        },
        {
          id: 'step-2',
          order: 1,
          label: 'Set eggs',
          stepText: 'Crack the eggs.',
          isBackground: false,
          ingredientIds: [],
        },
      ],
    });

    store.startSession({ recipeId: scrambled.id, cookPortions: null, mode: 'fresh' });
    expect(store.isLoading()).toBe(true);
    httpTesting.expectOne(`/api/recipes/${scrambled.id}`).flush(scrambled);

    expect(store.recipe()).toEqual(scrambled);
    expect(store.isLoading()).toBe(false);
    expect(store.error()).toBeNull();
    expect(store.steps().map(step => step.id)).toEqual(['step-1', 'step-2', 'step-3']);
    expect(store.totalSteps()).toBe(3);
    expect(store.currentStep()?.id).toBe('step-1');
    expect(store.currentStepId()).toBe('step-1');
    expect(store.isFirstStep()).toBe(true);
    expect(store.isLastStep()).toBe(false);
    httpTesting.verify();
  });

  it('should default cookPortions to the recipe baseServings when launch provides none', () => {
    const { store, httpTesting } = setup();
    const recipe = createMockCookingRecipe();

    loadRecipe(store, httpTesting, recipe.id).flush(recipe);

    expect(store.cookPortions()).toBe(recipe.baseServings);
    httpTesting.verify();
  });

  it('should keep the cookPortions provided at launch', () => {
    const { store, httpTesting } = setup();
    const recipe = createMockCookingRecipe();

    store.startSession({ recipeId: recipe.id, cookPortions: 3, mode: 'fresh' });
    httpTesting.expectOne(`/api/recipes/${recipe.id}`).flush(recipe);

    expect(store.cookPortions()).toBe(3);
    httpTesting.verify();
  });

  it('should expose not-found error on 404 and keep the recipe null', () => {
    const { store, httpTesting } = setup();

    loadRecipe(store, httpTesting, '44444444-4444-4444-8444-444444444444').flush(
      { message: 'Recipe not found' },
      { status: 404, statusText: 'Not Found' }
    );

    expect(store.recipe()).toBeNull();
    expect(store.isLoading()).toBe(false);
    expect(store.error()).toBe('ERRORS.RECIPE_NOT_FOUND');
    httpTesting.verify();
  });

  it('should expose service-unavailable error on gateway failures', () => {
    const { store, httpTesting } = setup();

    loadRecipe(store, httpTesting, '44444444-4444-4444-8444-444444444444').flush(
      { message: 'Service unavailable' },
      { status: 503, statusText: 'Service Unavailable' }
    );

    expect(store.error()).toBe('ERRORS.SERVICE_UNAVAILABLE');
    httpTesting.verify();
  });

  it('should expose load-failed error for other HTTP failures', () => {
    const { store, httpTesting } = setup();

    loadRecipe(store, httpTesting, '44444444-4444-4444-8444-444444444444').flush(
      { message: 'Server error' },
      { status: 500, statusText: 'Internal Server Error' }
    );

    expect(store.error()).toBe('ERRORS.RECIPE_LOAD_FAILED');
    httpTesting.verify();
  });

  it('should move between steps with next and previous, clamping at both ends', () => {
    const { store, httpTesting } = setup();
    // Dependency-free fixture: this test isolates navigation clamping, not the 3C preview gate.
    const recipe = createDependencyFreeCookingRecipe();

    loadRecipe(store, httpTesting, recipe.id).flush(recipe);

    store.previous();
    expect(store.currentStepIndex()).toBe(0);

    store.next();
    expect(store.currentStepIndex()).toBe(1);
    expect(store.isFirstStep()).toBe(false);
    expect(store.isLastStep()).toBe(false);

    store.next();
    expect(store.currentStepIndex()).toBe(2);
    expect(store.isLastStep()).toBe(true);

    store.next();
    expect(store.currentStepIndex()).toBe(2);
    httpTesting.verify();
  });

  it('should record the origin step on the first strip jump and return there via returnToStep', () => {
    const { store, httpTesting } = setup();
    const recipe = createMockCookingRecipe();

    loadRecipe(store, httpTesting, recipe.id).flush(recipe);

    store.goToStep(2);
    expect(store.currentStepIndex()).toBe(2);
    expect(store.returnStepIndex()).toBe(0);

    store.returnToStep();
    expect(store.currentStepIndex()).toBe(0);
    expect(store.returnStepIndex()).toBeNull();
    httpTesting.verify();
  });

  it('should let the first jump win when jumping to several steps before returning', () => {
    const { store, httpTesting } = setup();
    const recipe = createMockCookingRecipe();

    loadRecipe(store, httpTesting, recipe.id).flush(recipe);

    store.goToStep(1);
    store.goToStep(2);
    expect(store.returnStepIndex()).toBe(0);

    store.returnToStep();
    expect(store.currentStepIndex()).toBe(0);
    httpTesting.verify();
  });

  it('should clear the return step when jumping back to it and ignore invalid indices', () => {
    const { store, httpTesting } = setup();
    const recipe = createMockCookingRecipe();

    loadRecipe(store, httpTesting, recipe.id).flush(recipe);

    store.goToStep(2);
    expect(store.returnStepIndex()).toBe(0);

    store.goToStep(0);
    expect(store.currentStepIndex()).toBe(0);
    expect(store.returnStepIndex()).toBeNull();

    store.goToStep(-1);
    store.goToStep(99);
    expect(store.currentStepIndex()).toBe(0);
    httpTesting.verify();
  });

  it('should keep the return step across sequential navigation until the cook lands on it', () => {
    const { store, httpTesting } = setup();
    // Dependency-free fixture: this test isolates the return-step affordance, not the 3C preview gate.
    const recipe = createDependencyFreeCookingRecipe();

    loadRecipe(store, httpTesting, recipe.id).flush(recipe);

    store.goToStep(2);
    expect(store.returnStepIndex()).toBe(0);

    // The "Back to Step 1" affordance survives steps that are not the return target.
    store.previous();
    expect(store.currentStepIndex()).toBe(1);
    expect(store.returnStepIndex()).toBe(0);

    store.next();
    expect(store.currentStepIndex()).toBe(2);
    expect(store.returnStepIndex()).toBe(0);

    // Landing on the return target clears it.
    store.previous();
    store.previous();
    expect(store.currentStepIndex()).toBe(0);
    expect(store.returnStepIndex()).toBeNull();
    httpTesting.verify();
  });

  it('should not auto-complete timer steps on Next but should complete steps without timers', () => {
    const { store, httpTesting } = setup();
    // Dependency-free fixture: this test isolates auto-complete-on-Next, not the 3C preview gate.
    const recipe = createDependencyFreeCookingRecipe();

    loadRecipe(store, httpTesting, recipe.id).flush(recipe);

    expect(store.completedStepIds()).toEqual([]);

    // step-1 carries timerSeconds: Next skips the completion mark (#37 close-out guard).
    store.next();
    expect(store.completedStepIds()).toEqual([]);

    // step-2 has no timer: leaving it behind completes it.
    store.next();
    expect(store.completedStepIds()).toEqual(['step-2']);

    // Going back never un-completes, and re-advancing does not duplicate.
    store.previous();
    expect(store.completedStepIds()).toEqual(['step-2']);
    store.next();
    expect(store.completedStepIds()).toEqual(['step-2']);
    httpTesting.verify();
  });

  it('should open and close the all-steps sheet', () => {
    const { store, httpTesting } = setup();
    const recipe = createMockCookingRecipe();

    loadRecipe(store, httpTesting, recipe.id).flush(recipe);

    expect(store.isAllStepsOpen()).toBe(false);

    store.openAllSteps();
    expect(store.isAllStepsOpen()).toBe(true);

    store.closeAllSteps();
    expect(store.isAllStepsOpen()).toBe(false);
    httpTesting.verify();
  });

  it('should reset session state when starting a fresh session', () => {
    const { store, httpTesting } = setup();
    const first = createMockCookingRecipe();

    loadRecipe(store, httpTesting, first.id).flush(first);
    store.next();
    store.openAllSteps();

    store.startSession({ recipeId: first.id, cookPortions: 4, mode: 'fresh' });
    expect(store.isLoading()).toBe(true);
    expect(store.recipe()).toBeNull();
    expect(store.currentStepIndex()).toBe(0);
    expect(store.returnStepIndex()).toBeNull();
    expect(store.completedStepIds()).toEqual([]);
    expect(store.isAllStepsOpen()).toBe(false);
    expect(store.isPreviewingNext()).toBe(false);

    httpTesting.expectOne(`/api/recipes/${first.id}`).flush(first);
    expect(store.cookPortions()).toBe(4);
    httpTesting.verify();
  });

  it('should expose scaleFactor from cookPortions and recipe baseServings', () => {
    const { store, httpTesting } = setup();
    expect(store.scaleFactor()).toBe(1);

    const recipe = createMockCookingRecipe({ baseServings: 2 });
    store.startSession({ recipeId: recipe.id, cookPortions: 3, mode: 'fresh' });
    httpTesting.expectOne(`/api/recipes/${recipe.id}`).flush(recipe);

    expect(store.scaleFactor()).toBe(1.5);
    expect(store.effectivePortions()).toBe(3);

    const zeroServings = createMockCookingRecipe({ baseServings: 0 });
    store.startSession({ recipeId: zeroServings.id, cookPortions: 3, mode: 'fresh' });
    httpTesting.expectOne(`/api/recipes/${zeroServings.id}`).flush(zeroServings);

    expect(store.scaleFactor()).toBe(1);
    httpTesting.verify();
  });

  it('should clear the persisted session and reset state on clearSession', () => {
    const { store, httpTesting, storage } = setup();
    const recipe = createMockCookingRecipe();

    loadRecipe(store, httpTesting, recipe.id).flush(recipe);
    store.startTimer('step-1');
    expect(storage.read()).not.toBeNull();

    store.clearSession();

    expect(storage.read()).toBeNull();
    expect(store.recipe()).toBeNull();
    expect(store.timers()).toEqual({});
    expect(store.isMuted()).toBe(false);
    httpTesting.verify();
  });

  it('should reset only on a remote session clear, ignoring other keys and writes', () => {
    const { store, httpTesting } = setup();
    const recipe = createMockCookingRecipe();

    loadRecipe(store, httpTesting, recipe.id).flush(recipe);

    window.dispatchEvent(new StorageEvent('storage', { key: 'some-other-key', newValue: '{}' }));
    // Remote writes stay last-write-wins: only a remote *clear* resets this tab.
    window.dispatchEvent(new StorageEvent('storage', { key: COOKING_SESSION_STORAGE_KEY, newValue: '{"version":1}' }));
    expect(store.recipe()).not.toBeNull();

    window.dispatchEvent(new StorageEvent('storage', { key: COOKING_SESSION_STORAGE_KEY, newValue: null }));
    expect(store.recipe()).toBeNull();
    expect(store.currentStepIndex()).toBe(0);
    expect(store.timers()).toEqual({});
    httpTesting.verify();
  });

  it('should persist meaningful session state without returnTo', () => {
    const { store, httpTesting, storage } = setup();
    const recipe = createMockCookingRecipe();

    loadRecipe(store, httpTesting, recipe.id).flush(recipe);
    store.goToStep(2);
    store.toggleMute();

    const stored = storage.read();
    expect(stored).not.toBeNull();
    expect(stored?.activeRecipeId).toBe(recipe.id);
    expect(stored?.cookPortions).toBe(recipe.baseServings);
    expect(stored?.currentStepIndex).toBe(2);
    expect(stored?.returnStepIndex).toBe(0);
    expect(stored?.isMuted).toBe(true);
    expect(stored?.timers).toEqual({});
    expect(JSON.stringify(stored)).not.toContain('returnTo');
    httpTesting.verify();
  });
});
