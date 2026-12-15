import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import { vi } from 'vitest';

import { AuthStore, createMockUserProfile } from '@/core';
import { AudioCueService, CookingSessionStorageService } from '@/features/cooking';
import { COOKING_SESSION_STORAGE_KEY } from '@/features/cooking/cooking-session.record';
import type { PersistedCookingSession } from '@/features/cooking/cooking-session.types';

import { createMockOriginalRecipe } from '../../testing/mock-recipe';
import RecipeDetailView from './recipe-detail';

describe('RecipeDetailView resume cooking', () => {
  const recipe = createMockOriginalRecipe();

  function storedSession(overrides: Partial<PersistedCookingSession> = {}): PersistedCookingSession {
    return {
      version: 1,
      activeRecipeId: recipe.id,
      cookPortions: 4,
      currentStepIndex: 1,
      returnStepIndex: null,
      completedStepIds: [],
      autoCompletedStepIds: [],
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

    const fixture = TestBed.createComponent(RecipeDetailView);
    httpTesting.expectOne(`/api/recipes/${recipe.id}`).flush(recipe);
    await fixture.whenStable();

    return { fixture, el: fixture.nativeElement as HTMLElement, httpTesting, navigateSpy, unlockSpy };
  }

  afterEach(() => {
    window.localStorage.removeItem(COOKING_SESSION_STORAGE_KEY);
  });

  it('should show the Resume cooking pill and pre-fill Cook Portions from the stored session', async () => {
    const { el, httpTesting, navigateSpy, unlockSpy } = await setup({ stored: storedSession() });

    const pill = el.querySelector<HTMLButtonElement>('[data-testid="recipe-resume-cooking-button"]');
    expect(pill).not.toBeNull();
    expect(pill?.textContent).toContain('Resume cooking');

    pill?.click();
    expect(unlockSpy).toHaveBeenCalled();
    expect(navigateSpy).toHaveBeenCalledWith(['/cook', recipe.id], {
      state: { cookPortions: 4, returnTo: `/recipes/${recipe.id}` },
    });

    httpTesting.verify();
  });

  it('should hide the pill and keep baseServings portions without a stored session', async () => {
    const { el, httpTesting, navigateSpy } = await setup({ stored: null });

    expect(el.querySelector('[data-testid="recipe-resume-cooking-button"]')).toBeNull();

    el.querySelector<HTMLButtonElement>('[data-testid="recipe-start-cooking-button"]')?.click();
    expect(navigateSpy).toHaveBeenCalledWith(['/cook', recipe.id], {
      state: { cookPortions: recipe.baseServings, returnTo: `/recipes/${recipe.id}` },
    });

    httpTesting.verify();
  });

  it('should hide the pill for a stored session of a different recipe', async () => {
    const { el, httpTesting } = await setup({
      stored: storedSession({ activeRecipeId: '44444444-4444-4444-8444-444444444444' }),
    });

    expect(el.querySelector('[data-testid="recipe-resume-cooking-button"]')).toBeNull();
    httpTesting.verify();
  });
});
