import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';

import { AuthStore, createMockUserProfile } from '@/core';
import { CookingSessionStore } from '@/features/cooking';
import { resolveCookingLaunchInputs, resolveSessionLaunchAction } from '@/features/cooking/cooking-launch';
import { COOKING_SESSION_STORAGE_KEY, serializeCookingSession } from '@/features/cooking/cooking-session.record';
import type { PersistedCookingSession, StepTimerState } from '@/features/cooking/cooking-session.types';
import { runningTimer } from '@/features/cooking/testing/cooking-mode-view-harness';
import { storedSession } from '@/features/cooking/testing/cooking-session.fixture';
import { createMockCookingRecipe, MOCK_COOKING_RECIPE_ID } from '@/features/cooking/testing/mock-cooking-recipe';
import { ZenToastService } from '@ui/toast';

import KajetShell from './kajet-shell';

describe('KajetShell', () => {
  @Component({ template: '' })
  class CookRouteStub {}

  const sampleUser = createMockUserProfile({
    email: 'maria@kajet.local',
    displayName: 'Maria Nowak',
    activeHousehold: {
      id: '22222222-2222-4222-8222-222222222222',
      role: 'owner',
    },
  });

  async function setup(options: { waitStable?: boolean; appMode?: 'simple' | 'macro'; flushShopping?: boolean } = {}) {
    history.replaceState(null, '');
    await TestBed.configureTestingModule({
      imports: [KajetShell],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'cook/:id', component: CookRouteStub },
          { path: 'shopping-list', component: CookRouteStub },
        ]),
      ],
    }).compileComponents();

    const authStore = TestBed.inject(AuthStore);
    const httpTesting = TestBed.inject(HttpTestingController);
    const toastService = TestBed.inject(ZenToastService);
    const hydratePromise = firstValueFrom(authStore.hydrateSession());
    httpTesting.expectOne('/api/auth/me').flush({ ...sampleUser, appMode: options.appMode ?? sampleUser.appMode });
    await hydratePromise;

    function flushShoppingRequests(): void {
      httpTesting
        .match(req => req.url === '/api/shopping-list')
        .forEach(req => req.flush({ items: [], plannedMealsCount: 0, dayMealCounts: {} }));
      httpTesting.match(req => req.url === '/api/pantry-staples').forEach(req => req.flush([]));
    }

    const mount = async (): Promise<ComponentFixture<KajetShell>> => {
      const fixture = TestBed.createComponent(KajetShell);
      if (options.waitStable === false) {
        fixture.detectChanges();
      } else {
        await fixture.whenStable();
      }
      if (options.flushShopping !== false) flushShoppingRequests();
      return fixture;
    };
    const fixture = await mount();

    return {
      fixture,
      el: fixture.nativeElement as HTMLElement,
      authStore,
      httpTesting,
      toastService,
      router: TestBed.inject(Router),
      mount,
    };
  }

  afterEach(() => {
    window.localStorage.removeItem(COOKING_SESSION_STORAGE_KEY);
    vi.useRealTimers();
  });

  function finishedTimer(stepId: string): StepTimerState {
    return {
      stepId,
      totalSeconds: 360,
      remainingSeconds: 0,
      targetEndTimestampMs: null,
      isRunning: false,
      isFinished: true,
      isAcknowledged: false,
    };
  }

  function bannerText(el: HTMLElement, testId: string): string {
    return el.querySelector(`[data-testid="${testId}"]`)?.textContent?.trim() ?? '';
  }

  it('should hydrate the authenticated shopping list when the shell boots', async () => {
    const { httpTesting } = await setup({ flushShopping: false });

    const listReq = httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/shopping-list');
    expect(listReq.request.params.get('anchorDate')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(listReq.request.params.get('dates')).toContain(',');
    listReq.flush({ items: [], plannedMealsCount: 0, dayMealCounts: {} });

    httpTesting.expectOne(req => req.url === '/api/pantry-staples').flush([]);
    httpTesting.verify();
  });

  it('should dock the manual item quick bar only on the Shopping List route', async () => {
    const { el, fixture, router } = await setup();

    expect(el.querySelector('app-manual-item-bar')).toBeNull();

    await router.navigate(['/shopping-list']);
    await fixture.whenStable();
    expect(el.querySelector('app-manual-item-bar')).not.toBeNull();

    await router.navigate(['/cook/1']);
    await fixture.whenStable();
    expect(el.querySelector('app-manual-item-bar')).toBeNull();
  });

  it('should hydrate the persisted cooking session and dock the banner when the shell boots', async () => {
    const recipe = createMockCookingRecipe();
    window.localStorage.setItem(COOKING_SESSION_STORAGE_KEY, serializeCookingSession(storedSession()));

    const { el, fixture, httpTesting } = await setup();
    const store = TestBed.inject(CookingSessionStore);

    const req = httpTesting.expectOne(`/api/recipes/${recipe.id}`);
    expect(req.request.method).toBe('GET');
    req.flush(recipe);
    await fixture.whenStable();

    expect(store.recipe()).toEqual(recipe);
    expect(store.hasActiveSession()).toBe(true);
    expect(el.querySelector('[data-testid="app-shell-dock-slot"] [data-testid="cooking-banner"]')).not.toBeNull();
    httpTesting.verify();
  });

  it('should not re-fetch the recipe when the shell remounts over a hydrated session', async () => {
    const recipe = createMockCookingRecipe();
    window.localStorage.setItem(COOKING_SESSION_STORAGE_KEY, serializeCookingSession(storedSession()));

    const { fixture, mount, httpTesting } = await setup();
    httpTesting.expectOne(`/api/recipes/${recipe.id}`).flush(recipe);
    await fixture.whenStable();

    // A remount (e.g. backing out of /cook/:id, where the shell never mounts and the view
    // launches the session itself) re-runs the shell trigger; the store's one-attempt guard
    // keeps it from queueing a second recipe fetch.
    const remounted = await mount();
    await remounted.whenStable();
    httpTesting.verify();

    expect(TestBed.inject(CookingSessionStore).hasActiveSession()).toBe(true);
  });

  it('should toggle Macro Mode via PATCH /api/users/me when shell switch is toggled', async () => {
    const { fixture, el, authStore, httpTesting } = await setup();

    const macroSwitch = el.querySelector<HTMLButtonElement>(
      '[data-testid="desktop-macro-mode-toggle"] button[role="switch"]'
    );
    macroSwitch?.click();
    await fixture.whenStable();

    const req = httpTesting.expectOne('/api/users/me');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ appMode: 'macro' });
    req.flush({ ...sampleUser, appMode: 'macro' });
    await fixture.whenStable();

    expect(authStore.isMacroMode()).toBe(true);
    httpTesting.verify();
  });

  it('should open dynamic AddRecipeDialog when the sidebar Add Recipe button is clicked', async () => {
    const { fixture, el, httpTesting } = await setup();

    const addBtn = el.querySelector<HTMLButtonElement>('[data-testid="app-shell-add-recipe"]');
    addBtn?.click();
    await fixture.whenStable();

    const dialog = document.body.querySelector('dialog[zen-dialog]');
    expect(dialog).not.toBeNull();
    expect(dialog?.querySelector('[data-testid="add-recipe-dialog"]')).not.toBeNull();

    dialog?.querySelector<HTMLButtonElement>('.zen-dialog-close')?.click();
    await fixture.whenStable();
    expect(document.body.querySelector('dialog[zen-dialog]')).toBeNull();
    httpTesting.verify();
  });

  it('should show an error toast when toggling Macro Mode from the shell fails', async () => {
    const { fixture, el, authStore, httpTesting, toastService } = await setup();

    const macroSwitch = el.querySelector<HTMLButtonElement>(
      '[data-testid="desktop-macro-mode-toggle"] button[role="switch"]'
    );
    macroSwitch?.click();
    await fixture.whenStable();

    httpTesting
      .expectOne('/api/users/me')
      .flush({ message: 'Server error' }, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();

    expect(authStore.isMacroMode()).toBe(false);
    expect(toastService.items().length).toBe(1);
    expect(toastService.items()[0]?.variant).toBe('danger');
    httpTesting.verify();
  });

  it('should omit redundant default-style step labels and tick the urgent banner timer live', async () => {
    vi.useFakeTimers();
    const stored: PersistedCookingSession = storedSession({
      timers: {
        'step-1': runningTimer('step-1', Date.now() + 300_000),
        'step-2': finishedTimer('step-2'),
      },
    });
    window.localStorage.setItem(COOKING_SESSION_STORAGE_KEY, serializeCookingSession(stored));
    const recipe = createMockCookingRecipe({
      steps: [
        {
          id: 'step-1',
          order: 0,
          label: 'Krok 1',
          stepText: 'Simmer the sauce until thick.',
          timerSeconds: 360,
          isBackground: true,
          ingredientIds: [],
        },
        { id: 'step-2', order: 1, label: 'Set eggs', stepText: 'Crack eggs.', isBackground: false, ingredientIds: [] },
      ],
    });

    const { el, fixture, httpTesting } = await setup({ waitStable: false });
    httpTesting.expectOne(`/api/recipes/${recipe.id}`).flush(recipe);
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();

    expect(bannerText(el, 'cooking-banner-step')).toBe('Step 1 of 2');
    expect(bannerText(el, 'cooking-banner-timer')).toBe('Set eggs · 00:00');
    httpTesting.verify();
  });

  it('should navigate to /cook/:id from the docked banner and confirm discard via the ✕ button', async () => {
    const stored = storedSession();
    window.localStorage.setItem(COOKING_SESSION_STORAGE_KEY, serializeCookingSession(stored));

    const { el, fixture, httpTesting, router } = await setup();
    httpTesting.expectOne(`/api/recipes/${MOCK_COOKING_RECIPE_ID}`).flush(createMockCookingRecipe());
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="cooking-banner-dismiss"]')?.click();
    await fixture.whenStable();
    expect(document.body.querySelector('dialog[zen-dialog]')).not.toBeNull();

    document.body.querySelector<HTMLButtonElement>('[data-testid="cooking-session-confirm-cancel-button"]')?.click();
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="cooking-banner"]')).not.toBeNull();

    el.querySelector<HTMLAnchorElement>('[data-testid="cooking-banner-link"]')?.click();
    await fixture.whenStable();
    expect(router.url).toBe(`/cook/${MOCK_COOKING_RECIPE_ID}`);
    const inputs = resolveCookingLaunchInputs(history.state, MOCK_COOKING_RECIPE_ID);
    expect(resolveSessionLaunchAction(stored, MOCK_COOKING_RECIPE_ID, inputs.cookPortions)).toBe('resume');

    el.querySelector<HTMLButtonElement>('[data-testid="cooking-banner-dismiss"]')?.click();
    await fixture.whenStable();
    document.body.querySelector<HTMLButtonElement>('[data-testid="cooking-session-confirm-accept-button"]')?.click();
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="cooking-banner"]')).toBeNull();
    expect(window.localStorage.getItem(COOKING_SESSION_STORAGE_KEY)).toBeNull();
    httpTesting.verify();
  });

  it('should show MacroFooter only on the exact Meal Plan route in Macro Mode', async () => {
    const { fixture, router } = await setup({ appMode: 'macro' });
    router.resetConfig([
      { path: 'meal-plan', component: CookRouteStub },
      { path: 'meal-plan-other', component: CookRouteStub },
      { path: 'cook/:id', component: CookRouteStub },
    ]);

    await router.navigateByUrl('/meal-plan?date=2026-12-20');
    await fixture.whenStable();
    expect(fixture.componentInstance.showMacroFooter()).toBe(true);

    await router.navigateByUrl('/meal-plan-other');
    await fixture.whenStable();
    expect(fixture.componentInstance.showMacroFooter()).toBe(false);
  });
});
