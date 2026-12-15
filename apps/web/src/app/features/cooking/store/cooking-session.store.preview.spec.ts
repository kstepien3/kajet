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

describe('CookingSessionStore step dependency preview gating', () => {
  function setup() {
    window.localStorage.removeItem(COOKING_SESSION_STORAGE_KEY);

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AudioCueService, useValue: { unlock: vi.fn(), playChime: vi.fn() } },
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

  it('should preview the next step in place instead of advancing while the dependency is incomplete', () => {
    const { store, httpTesting } = setup();
    loadOnDependentStep(store, httpTesting);

    expect(store.isPreviewingNext()).toBe(false);

    store.next();

    // The gate holds the cook on step-2 and exposes step-3 as a read-only preview.
    expect(store.currentStepIndex()).toBe(1);
    expect(store.isPreviewingNext()).toBe(true);
    expect(store.previewStep()?.id).toBe('step-3');
    expect(store.previewWaitStepNumber()).toBe(1);
    httpTesting.verify();
  });

  it('should close the preview, re-preview while the dependency stays incomplete, and advance once timer expiry completes it', () => {
    vi.useFakeTimers();
    const { store, httpTesting } = setup();
    loadOnDependentStep(store, httpTesting);

    store.next();
    expect(store.isPreviewingNext()).toBe(true);

    store.closePreview();
    expect(store.isPreviewingNext()).toBe(false);
    expect(store.previewStep()).toBeNull();

    // Returning from a preview re-previews: the dependency is still missing from completedStepIds.
    store.next();
    expect(store.isPreviewingNext()).toBe(true);
    expect(store.currentStepIndex()).toBe(1);

    // While the preview is open, Next is a no-op — it never advances further.
    store.next();
    expect(store.currentStepIndex()).toBe(1);
    store.closePreview();

    // Timer expiry (3B) completes step-1, which releases the gate for a normal advance.
    store.startTimer('step-1');
    vi.advanceTimersByTime(360_000);
    expect(store.completedStepIds()).toEqual(['step-1']);

    store.next();
    expect(store.isPreviewingNext()).toBe(false);
    expect(store.currentStepIndex()).toBe(2);
    httpTesting.verify();
  });

  it('should close the preview when navigation moves away from the active step', () => {
    const { store, httpTesting } = setup();
    loadOnDependentStep(store, httpTesting);

    // A strip/pill jump closes the preview and moves.
    store.next();
    expect(store.isPreviewingNext()).toBe(true);
    store.goToStep(0);
    expect(store.isPreviewingNext()).toBe(false);
    expect(store.currentStepIndex()).toBe(0);

    // previous closes the preview too.
    store.next(); // Normal advance to step-2: step-1 carries no dependsOnStepId.
    store.next(); // Gated: the preview opens on step-2's incomplete dependency.
    expect(store.isPreviewingNext()).toBe(true);
    store.previous();
    expect(store.isPreviewingNext()).toBe(false);
    expect(store.currentStepIndex()).toBe(0);

    // R3 keeps a return affordance across sequential navigation: land on the recorded step to
    // clear it and step back, so the block below records a fresh origin.
    store.goToStep(1);
    store.previous();

    // returnToStep closes the preview as well: jump to step-2 (recording step-1), preview, return.
    store.goToStep(1);
    expect(store.returnStepIndex()).toBe(0);
    store.next();
    expect(store.isPreviewingNext()).toBe(true);
    store.returnToStep();
    expect(store.isPreviewingNext()).toBe(false);
    expect(store.currentStepIndex()).toBe(0);
    expect(store.returnStepIndex()).toBeNull();
    httpTesting.verify();
  });

  it('should never persist the ephemeral preview state', () => {
    const { store, httpTesting, storage } = setup();
    loadOnDependentStep(store, httpTesting);

    store.next();
    expect(store.isPreviewingNext()).toBe(true);
    // A timer start persists the session while the preview is open.
    store.startTimer('step-1');

    const stored = storage.read();
    expect(stored).not.toBeNull();
    expect(JSON.stringify(stored)).not.toContain('isPreviewingNext');
    httpTesting.verify();
  });
});
