import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ZenToastService } from '@ui/toast';

import { COOKING_SESSION_STORAGE_KEY } from '../cooking-session.record';
import { AudioCueService } from '../services/audio-cue.service';
import { createMockCookingRecipe } from '../testing/mock-cooking-recipe';
import { CookingSessionStore } from './cooking-session.store';

describe('CookingSessionStore family note', () => {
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
    vi.spyOn(TestBed.inject(ZenToastService), 'show');

    return { store, httpTesting, unlockSpy, chimeSpy, cancelChimeSpy };
  }

  /** Loads the shared fixture recipe (note: null) into the store. */
  function loadRecipe(store: InstanceType<typeof CookingSessionStore>, httpTesting: HttpTestingController) {
    const recipe = createMockCookingRecipe();
    store.startSession({ recipeId: recipe.id, cookPortions: null, mode: 'fresh' });
    httpTesting.expectOne(`/api/recipes/${recipe.id}`).flush(recipe);
    return recipe;
  }

  afterEach(() => {
    vi.useRealTimers();
    // Specs share one jsdom environment: never leak a persisted session into the next file.
    window.localStorage.removeItem(COOKING_SESSION_STORAGE_KEY);
  });

  it('should PATCH the trimmed family note and swap in the updated recipe', () => {
    const { store, httpTesting } = setup();
    const recipe = loadRecipe(store, httpTesting);

    let saved: boolean | undefined;
    store.saveFamilyNote('  Grandma adds cinnamon at the end  ').subscribe(result => (saved = result));

    const req = httpTesting.expectOne(`/api/recipes/${recipe.id}`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ note: 'Grandma adds cinnamon at the end' });
    req.flush({ ...recipe, note: 'Grandma adds cinnamon at the end' });

    expect(saved).toBe(true);
    expect(store.recipe()?.note).toBe('Grandma adds cinnamon at the end');
    httpTesting.verify();
  });

  it('should clear the family note with a null PATCH when the draft trims to empty', () => {
    const { store, httpTesting } = setup();
    const recipe = loadRecipe(store, httpTesting);

    let saved: boolean | undefined;
    store.saveFamilyNote('   ').subscribe(result => (saved = result));

    const req = httpTesting.expectOne(`/api/recipes/${recipe.id}`);
    expect(req.request.body).toEqual({ note: null });
    req.flush({ ...recipe, note: null });

    expect(saved).toBe(true);
    expect(store.recipe()?.note).toBeNull();
    httpTesting.verify();
  });

  it('should resolve false and keep the recipe note when the PATCH fails', () => {
    const { store, httpTesting } = setup();
    const recipe = loadRecipe(store, httpTesting);

    let saved: boolean | undefined;
    store.saveFamilyNote('Grandma adds cinnamon').subscribe(result => (saved = result));

    const req = httpTesting.expectOne(`/api/recipes/${recipe.id}`);
    req.flush('Note update failed', { status: 500, statusText: 'Server Error' });

    expect(saved).toBe(false);
    expect(store.recipe()?.note).toBeNull();
    httpTesting.verify();
  });
});
