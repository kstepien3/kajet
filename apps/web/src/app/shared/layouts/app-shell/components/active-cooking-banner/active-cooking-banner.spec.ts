import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';

import { CookingSessionStore } from '@/features/cooking';
import { resolveCookingLaunchInputs, resolveSessionLaunchAction } from '@/features/cooking/cooking-launch';
import { COOKING_SESSION_STORAGE_KEY, serializeCookingSession } from '@/features/cooking/cooking-session.record';
import type { PersistedCookingSession, StepTimerState } from '@/features/cooking/cooking-session.types';
import { runningTimer } from '@/features/cooking/testing/cooking-mode-view-harness';
import { storedSession } from '@/features/cooking/testing/cooking-session.fixture';
import { createMockCookingRecipe, MOCK_COOKING_RECIPE_ID } from '@/features/cooking/testing/mock-cooking-recipe';

import { ActiveCookingBanner } from './active-cooking-banner';

describe('ActiveCookingBanner', () => {
  /** Stand-in for the Cooking Mode route so banner taps navigate for real. */
  @Component({ template: '' })
  class CookRouteStub {}

  async function setup() {
    window.localStorage.removeItem(COOKING_SESSION_STORAGE_KEY);
    // The unit-test runner shares workers across files (isolate defaults to false), so a spec
    // that ran earlier can leave its launch state behind; start from a clean history.state.
    history.replaceState(null, '');
    await TestBed.configureTestingModule({
      imports: [ActiveCookingBanner],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'cook/:id', component: CookRouteStub }]),
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(ActiveCookingBanner);
    return {
      fixture,
      el: fixture.nativeElement as HTMLElement,
      store: TestBed.inject(CookingSessionStore),
      httpTesting: TestBed.inject(HttpTestingController),
      router: TestBed.inject(Router),
    };
  }

  afterEach(() => {
    window.localStorage.removeItem(COOKING_SESSION_STORAGE_KEY);
    vi.useRealTimers();
  });

  function seed(overrides: Partial<PersistedCookingSession> = {}): PersistedCookingSession {
    const stored = storedSession(overrides);
    window.localStorage.setItem(COOKING_SESSION_STORAGE_KEY, serializeCookingSession(stored));
    return stored;
  }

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

  /** Hydrates the persisted session and flushes the recipe fetch, leaving the banner rendered. */
  async function mountWithSession(overrides: Partial<PersistedCookingSession> = {}) {
    const harness = await setup();
    const stored = seed(overrides);
    harness.store.hydratePersistedSession();
    harness.httpTesting.expectOne(`/api/recipes/${MOCK_COOKING_RECIPE_ID}`).flush(createMockCookingRecipe());
    await harness.fixture.whenStable();
    return { ...harness, stored };
  }

  function text(el: HTMLElement, testId: string): string {
    return el.querySelector(`[data-testid="${testId}"]`)?.textContent?.trim() ?? '';
  }

  function click(el: HTMLElement, testId: string): void {
    el.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`)?.click();
  }

  function bodyClick(testId: string): void {
    document.body.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`)?.click();
  }

  it('should render title, step counter, and the most-urgent timer chip when a session is active', async () => {
    const { el, httpTesting } = await mountWithSession({
      currentStepIndex: 1,
      timers: { 'step-1': finishedTimer('step-1') },
    });

    const banner = el.querySelector('[data-testid="cooking-banner"]');
    expect(banner).not.toBeNull();
    expect(banner?.getAttribute('aria-label')).toBe('Active cooking session');
    expect(text(el, 'cooking-banner-title')).toBe('Shakshuka with Feta');
    expect(text(el, 'cooking-banner-step')).toBe('Step 2 of 3: Set eggs');

    const chip = el.querySelector('[data-testid="cooking-banner-timer"]');
    expect(chip?.textContent?.trim()).toBe('Simmer sauce · 00:00');
    expect(chip?.classList.contains('is-finished-unacknowledged')).toBe(true);

    expect(el.querySelector('[data-testid="cooking-banner-dismiss"]')?.getAttribute('aria-label')).toBe(
      'Discard cooking session'
    );
    httpTesting.verify();
  });

  it('should omit the redundant default-style step label from the banner step text', async () => {
    const harness = await setup();
    seed();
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
        { id: 'step-2', order: 1, label: 'Serve', stepText: 'Serve hot.', isBackground: false, ingredientIds: [] },
      ],
    });

    harness.store.hydratePersistedSession();
    harness.httpTesting.expectOne(`/api/recipes/${MOCK_COOKING_RECIPE_ID}`).flush(recipe);
    await harness.fixture.whenStable();

    // "Krok 1" at position 1 repeats the default name: the counter stands alone, ": " never appears.
    expect(text(harness.el, 'cooking-banner-step')).toBe('Step 1 of 2');
    harness.httpTesting.verify();
  });

  it('should stay hidden without a stored session and while the recipe fetch is loading', async () => {
    const { fixture, el, store, httpTesting } = await setup();

    // No stored session: hydration is a no-op, no request, nothing renders.
    store.hydratePersistedSession();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="cooking-banner"]')).toBeNull();
    httpTesting.verify();

    // Loading: the session is stored but the recipe fetch has not completed yet.
    seed();
    store.hydratePersistedSession();
    const request = httpTesting.expectOne(`/api/recipes/${MOCK_COOKING_RECIPE_ID}`);
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="cooking-banner"]')).toBeNull();

    // A failed fetch hides the banner: a 404 clears the stale stored session.
    request.flush({ message: 'Not Found' }, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="cooking-banner"]')).toBeNull();
    expect(window.localStorage.getItem(COOKING_SESSION_STORAGE_KEY)).toBeNull();
    httpTesting.verify();
  });

  it('should hide after clearSession drops the session', async () => {
    const { el, fixture, store, httpTesting } = await mountWithSession();
    expect(el.querySelector('[data-testid="cooking-banner"]')).not.toBeNull();

    store.clearSession();
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="cooking-banner"]')).toBeNull();
    expect(window.localStorage.getItem(COOKING_SESSION_STORAGE_KEY)).toBeNull();
    httpTesting.verify();
  });

  it('should surface a finished-unacknowledged timer over a running one with less remaining', async () => {
    const { el, httpTesting } = await mountWithSession({
      timers: {
        'step-1': runningTimer('step-1', Date.now() + 30_000),
        'step-2': finishedTimer('step-2'),
      },
    });

    const chip = el.querySelector('[data-testid="cooking-banner-timer"]');
    expect(chip?.textContent?.trim()).toBe('Set eggs · 00:00');
    expect(chip?.classList.contains('is-finished-unacknowledged')).toBe(true);
    httpTesting.verify();
  });

  it('should pick the earliest step among several finished-unacknowledged timers', async () => {
    const { el, httpTesting } = await mountWithSession({
      timers: { 'step-2': finishedTimer('step-2'), 'step-1': finishedTimer('step-1') },
    });

    expect(text(el, 'cooking-banner-timer')).toBe('Simmer sauce · 00:00');
    httpTesting.verify();
  });

  it('should tick the chip countdown live while its timer runs', async () => {
    vi.useFakeTimers();
    const { el, fixture, httpTesting, store } = await setup();
    seed({ timers: { 'step-1': runningTimer('step-1', Date.now() + 300_000) } });

    store.hydratePersistedSession();
    httpTesting.expectOne(`/api/recipes/${MOCK_COOKING_RECIPE_ID}`).flush(createMockCookingRecipe());
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
    expect(text(el, 'cooking-banner-timer')).toContain('05:00');

    await vi.advanceTimersByTimeAsync(60_000);
    fixture.detectChanges();
    expect(text(el, 'cooking-banner-timer')).toContain('04:00');
    httpTesting.verify();
  });

  it('should navigate to the exact /cook/:id URL on tap, where the launch defaults resolve to resume', async () => {
    const { el, fixture, httpTesting, router, stored } = await mountWithSession();

    el.querySelector<HTMLAnchorElement>('[data-testid="cooking-banner-link"]')?.click();
    await fixture.whenStable();

    // Clean URL: no query params and no launch inputs in the navigation state.
    expect(router.url).toBe(`/cook/${MOCK_COOKING_RECIPE_ID}`);

    // The resume path from this entry: the defaults keep the recipe's Kartka as the return
    // target, and the stored same-recipe session resolves to `resume`.
    const inputs = resolveCookingLaunchInputs(history.state, MOCK_COOKING_RECIPE_ID);
    expect(inputs).toEqual({ cookPortions: null, returnTo: `/recipes/${MOCK_COOKING_RECIPE_ID}` });
    expect(resolveSessionLaunchAction(stored, MOCK_COOKING_RECIPE_ID, inputs.cookPortions)).toBe('resume');
    httpTesting.verify();
  });

  it('should open the discard confirmation from the ✕, keeping the session on cancel and clearing it on confirm', async () => {
    const { el, fixture, store, httpTesting, router } = await mountWithSession();

    // Cancel keeps the session, and the ✕ never triggers the banner's navigation.
    const urlBeforeDismiss = router.url;
    click(el, 'cooking-banner-dismiss');
    await fixture.whenStable();
    expect(router.url).toBe(urlBeforeDismiss);

    const dialog = document.body.querySelector('dialog[zen-dialog]');
    expect(dialog).not.toBeNull();
    expect(dialog?.textContent).toContain('Close Cooking Mode?');
    expect(dialog?.textContent).toContain('A timer is still running or waiting to be acknowledged.');
    expect(
      document.body.querySelector('[data-testid="cooking-session-confirm-accept-button"]')?.textContent?.trim()
    ).toBe('Close & discard');

    bodyClick('cooking-session-confirm-cancel-button');
    await fixture.whenStable();
    expect(document.body.querySelector('dialog[zen-dialog]')).toBeNull();
    expect(el.querySelector('[data-testid="cooking-banner"]')).not.toBeNull();
    expect(store.recipe()).not.toBeNull();
    expect(window.localStorage.getItem(COOKING_SESSION_STORAGE_KEY)).not.toBeNull();

    // Confirm clears the session: the banner and the stored record are gone.
    click(el, 'cooking-banner-dismiss');
    await fixture.whenStable();
    bodyClick('cooking-session-confirm-accept-button');
    await fixture.whenStable();
    expect(document.body.querySelector('dialog[zen-dialog]')).toBeNull();
    expect(el.querySelector('[data-testid="cooking-banner"]')).toBeNull();
    expect(store.recipe()).toBeNull();
    expect(window.localStorage.getItem(COOKING_SESSION_STORAGE_KEY)).toBeNull();
    httpTesting.verify();
  });

  it('should render the ✕ as a circular target separated from the tap link by a divider', async () => {
    const { el, httpTesting } = await mountWithSession();

    expect(el.querySelector('[data-testid="cooking-banner-dismiss"]')?.getAttribute('data-shape')).toBe('circle');

    // The divider sits between the tap link and the ✕ (prototype `w-px h-7` separator).
    const children = [...(el.querySelector('[data-testid="cooking-banner"]')?.children ?? [])];
    expect(children.at(-2)?.classList.contains('cooking-banner-divider')).toBe(true);
    expect(children.at(-1)?.getAttribute('data-testid')).toBe('cooking-banner-dismiss');

    httpTesting.verify();
  });
});
