import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import { vi } from 'vitest';

import { AuthStore, createMockUserProfile } from '@/core';
import { AudioCueService, CookingSessionStorageService, CookingSessionStore } from '@/features/cooking';
import { COOKING_SESSION_STORAGE_KEY } from '@/features/cooking/cooking-session.record';
import type { PersistedCookingSession } from '@/features/cooking/cooking-session.types';

import { createMockOriginalRecipe } from '../../testing/mock-recipe';
import RecipeDetailView from './recipe-detail';

describe('RecipeDetailView resume cooking', () => {
  const recipe = createMockOriginalRecipe();
  const otherRecipeId = '44444444-4444-4444-8444-444444444444';

  function storedSession(overrides: Partial<PersistedCookingSession> = {}): PersistedCookingSession {
    return {
      version: 1,
      activeRecipeId: recipe.id,
      cookPortions: 4,
      currentStepIndex: 1,
      completedStepIds: [],
      autoCompletedStepIds: [],
      acknowledgedDependencyStepIds: [],
      timers: {},
      isMuted: false,
      ...overrides,
    };
  }

  async function setup(options?: { stored?: PersistedCookingSession | null }) {
    const paramMap$ = new BehaviorSubject(convertToParamMap({ id: recipe.id }));

    await TestBed.configureTestingModule({
      imports: [RecipeDetailView],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { paramMap: paramMap$.asObservable() },
        },
      ],
    }).compileComponents();

    const authStore = TestBed.inject(AuthStore);
    const httpTesting = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const unlockSpy = vi.spyOn(TestBed.inject(AudioCueService), 'unlock');

    const hydratePromise = firstValueFrom(authStore.hydrateSession());
    httpTesting.expectOne('/api/auth/me').flush(createMockUserProfile());
    await hydratePromise;

    const storage = TestBed.inject(CookingSessionStorageService);
    if (options?.stored) storage.write(options.stored);

    // Shell-bootstrap parity: the Resume pill derives live from the cooking session store,
    // so hydrate the persisted session exactly like the app shell does.
    const cookingStore = TestBed.inject(CookingSessionStore);
    cookingStore.hydratePersistedSession();

    const fixture = TestBed.createComponent(RecipeDetailView);

    // The view loads this recipe; hydration adds a second fetch for the stored session's
    // recipe — the very same URL when the session belongs to this recipe.
    const sessionRecipeId = options?.stored?.activeRecipeId;
    if (sessionRecipeId === recipe.id) {
      for (const request of httpTesting.match(`/api/recipes/${recipe.id}`)) {
        request.flush(recipe);
      }
    } else {
      httpTesting.expectOne(`/api/recipes/${recipe.id}`).flush(recipe);
      if (sessionRecipeId) {
        httpTesting
          .expectOne(`/api/recipes/${sessionRecipeId}`)
          .flush(createMockOriginalRecipe({ id: sessionRecipeId }));
      }
    }
    await fixture.whenStable();

    return { fixture, el: fixture.nativeElement as HTMLElement, httpTesting, navigateSpy, unlockSpy, cookingStore };
  }

  afterEach(() => {
    window.localStorage.removeItem(COOKING_SESSION_STORAGE_KEY);
  });

  it('should offer Resume cooking on the single CTA and pre-fill Cook Portions from the stored session', async () => {
    const { el, httpTesting, navigateSpy, unlockSpy } = await setup({ stored: storedSession() });

    // One merged CTA (prototype parity): solid primary, label switches with the session state.
    const cta = el.querySelector<HTMLButtonElement>('[data-testid="recipe-start-cooking-button"]');
    expect(cta).not.toBeNull();
    expect(cta?.textContent).toContain('Resume cooking');
    expect(el.querySelector('[data-testid="recipe-resume-cooking-button"]')).toBeNull();

    cta?.click();
    expect(unlockSpy).toHaveBeenCalled();
    expect(navigateSpy).toHaveBeenCalledWith(['/cook', recipe.id], {
      state: { cookPortions: 4, returnTo: `/recipes/${recipe.id}` },
    });

    httpTesting.verify();
  });

  it('should label the CTA Start cooking and keep baseServings portions without a stored session', async () => {
    const { el, httpTesting, navigateSpy } = await setup({ stored: null });

    const cta = el.querySelector<HTMLButtonElement>('[data-testid="recipe-start-cooking-button"]');
    expect(cta?.textContent).toContain('Start cooking');

    cta?.click();
    expect(navigateSpy).toHaveBeenCalledWith(['/cook', recipe.id], {
      state: { cookPortions: recipe.baseServings, returnTo: `/recipes/${recipe.id}` },
    });

    httpTesting.verify();
  });

  it('should label the CTA Start cooking for a stored session of a different recipe', async () => {
    const { el, httpTesting } = await setup({ stored: storedSession({ activeRecipeId: otherRecipeId }) });

    expect(el.querySelector('[data-testid="recipe-start-cooking-button"]')?.textContent).toContain('Start cooking');
    httpTesting.verify();
  });

  it('should flip the CTA back to Start cooking when the session store discards the session', async () => {
    const { fixture, el, httpTesting, cookingStore } = await setup({ stored: storedSession() });

    const cta = el.querySelector<HTMLButtonElement>('[data-testid="recipe-start-cooking-button"]');
    expect(cta?.textContent).toContain('Resume cooking');

    // The banner's ✕ confirmation (and Finish!) clear the session through the store; the CTA
    // must flip live instead of keeping the stale one-shot storage read.
    cookingStore.clearSession();
    fixture.detectChanges();
    expect(cta?.textContent).toContain('Start cooking');

    httpTesting.verify();
  });
});
