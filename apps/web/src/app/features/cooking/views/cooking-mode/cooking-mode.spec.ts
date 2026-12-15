import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import type { RecipeResponse } from '@kajet/shared-contracts';
import { BehaviorSubject } from 'rxjs';
import { vi } from 'vitest';

import { CookingSessionStore } from '../../store/cooking-session.store';
import { createMockCookingRecipe } from '../../testing/mock-cooking-recipe';
import CookingModeView from './cooking-mode';

describe('CookingModeView', () => {
  const recipe = createMockCookingRecipe();

  async function setup(options?: {
    recipe?: RecipeResponse;
    state?: unknown;
    skipFlush?: boolean;
    error?: { status: number; statusText: string };
  }) {
    history.replaceState(options?.state ?? null, '');
    const currentRecipe = options?.recipe ?? recipe;
    const paramMap$ = new BehaviorSubject(convertToParamMap({ id: currentRecipe.id }));

    await TestBed.configureTestingModule({
      imports: [CookingModeView],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { paramMap: paramMap$.asObservable() },
        },
      ],
    }).compileComponents();

    const httpTesting = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);
    const store = TestBed.inject(CookingSessionStore);
    const navigateByUrlSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const fixture = TestBed.createComponent(CookingModeView);
    const request = httpTesting.expectOne(`/api/recipes/${currentRecipe.id}`);
    if (!options?.skipFlush) {
      if (options?.error) {
        request.flush({ message: options.error.statusText }, options.error);
      } else {
        request.flush(currentRecipe);
      }
    }
    await fixture.whenStable();

    return {
      fixture,
      el: fixture.nativeElement as HTMLElement,
      httpTesting,
      request,
      router,
      store,
      navigateByUrlSpy,
    };
  }

  function click(el: HTMLElement, testId: string): void {
    el.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`)?.click();
  }

  function clickNth(el: HTMLElement, testId: string, index: number): void {
    el.querySelectorAll<HTMLButtonElement>(`[data-testid="${testId}"]`)[index]?.click();
  }

  function text(el: HTMLElement, testId: string): string {
    return el.querySelector(`[data-testid="${testId}"]`)?.textContent?.trim() ?? '';
  }

  it('should render the header, step counter with label, and step-scoped scaled ingredients from history.state', async () => {
    const { el, httpTesting } = await setup({ state: { cookPortions: 4, returnTo: '/meal-plan' } });

    // Prototype hierarchy: the recipe title is the small uppercase label above the
    // dominant "Step X of N" counter, both inside a single h1 for screen readers.
    expect(el.querySelector('.cooking-header-titles')?.querySelector('.cooking-title')?.textContent?.trim()).toBe(
      'Shakshuka with Feta'
    );
    expect(el.querySelector('h1')?.textContent).toContain('Shakshuka with Feta');
    expect(text(el, 'cooking-step-counter')).toBe('Step 1 of 3: Simmer sauce');

    const quantities = Array.from(el.querySelectorAll('[data-testid="cooking-step-ingredient-quantity"]')).map(node =>
      node.textContent?.trim()
    );
    expect(quantities).toEqual(['800 g', '20 ml']);
    const names = Array.from(el.querySelectorAll('.cooking-ingredient-name')).map(node => node.textContent?.trim());
    expect(names).toEqual(['Chopped tomatoes', 'Olive oil']);

    const mentions = Array.from(el.querySelectorAll('[data-testid="cooking-step-mention"]')).map(node =>
      node.textContent?.trim()
    );
    expect(mentions).toEqual(['20 ml Olive oil', '800 g Chopped tomatoes']);
    expect(text(el, 'cooking-step-text')).not.toContain('@{ing:');

    httpTesting.verify();
  });

  it('should render zero macro UI regardless of stored ingredient macros', async () => {
    const { el, httpTesting } = await setup();

    expect(el.querySelector('[data-testid="macro-pill"]')).toBeNull();
    expect(el.textContent).not.toContain('kcal');
    expect(el.textContent).not.toContain('Macros');

    httpTesting.verify();
  });

  it('should default cookPortions to baseServings and returnTo to the recipe Kartka on a direct visit', async () => {
    const { el, fixture, httpTesting, navigateByUrlSpy } = await setup({ state: null });

    const quantities = Array.from(el.querySelectorAll('[data-testid="cooking-step-ingredient-quantity"]')).map(node =>
      node.textContent?.trim()
    );
    expect(quantities).toEqual(['400 g', '10 ml']);

    click(el, 'cooking-close-button');
    await fixture.whenStable();
    expect(navigateByUrlSpy).toHaveBeenCalledWith(`/recipes/${recipe.id}`);

    httpTesting.verify();
  });

  it('should omit the step label after the counter and the ingredient card for a step without ingredients', async () => {
    const { el, fixture, httpTesting } = await setup();

    click(el, 'cooking-next-button');
    click(el, 'cooking-next-button');
    await fixture.whenStable();

    expect(text(el, 'cooking-step-counter')).toBe('Step 3 of 3');
    expect(el.querySelector('[data-testid="cooking-step-ingredients"]')).toBeNull();
    expect(text(el, 'cooking-step-text')).toBe('Serve hot with crusty bread.');

    httpTesting.verify();
  });

  it('should navigate to the validated returnTo on Close and on Finish! on the last step', async () => {
    const { el, fixture, httpTesting, navigateByUrlSpy } = await setup({ state: { returnTo: '/meal-plan' } });

    click(el, 'cooking-close-button');
    await fixture.whenStable();
    expect(navigateByUrlSpy).toHaveBeenCalledWith('/meal-plan');

    navigateByUrlSpy.mockClear();
    click(el, 'cooking-next-button');
    click(el, 'cooking-next-button');
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="cooking-next-button"]')).toBeNull();
    expect(el.querySelector('[data-testid="cooking-finish-button"]')).not.toBeNull();

    click(el, 'cooking-finish-button');
    await fixture.whenStable();
    expect(navigateByUrlSpy).toHaveBeenCalledWith('/meal-plan');

    httpTesting.verify();
  });

  it('should reflect completion in the strip and sheet after advancing with Next', async () => {
    const { el, fixture, httpTesting } = await setup();

    click(el, 'cooking-next-button');
    await fixture.whenStable();

    expect(el.querySelectorAll('[data-testid="cooking-strip-step"][data-color="success"]').length).toBe(1);
    expect(el.querySelector('[data-testid="cooking-strip-step"]')?.getAttribute('aria-label')).toBe(
      'Step 1, completed'
    );

    click(el, 'cooking-all-steps-button');
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="cooking-sheet-step"].cooking-sheet-step-done')).not.toBeNull();

    httpTesting.verify();
  });

  it('should render the step-progress strip inside the footer bar and no Mark done control', async () => {
    const { el, httpTesting } = await setup();

    const footer = el.querySelector('.cooking-footer');
    expect(footer?.querySelector('[data-testid="cooking-strip"]')).not.toBeNull();
    expect(el.querySelector('.cooking-header')?.querySelector('[data-testid="cooking-strip"]')).toBeNull();
    expect(el.querySelector('[data-testid="cooking-mark-done-button"]')).toBeNull();

    httpTesting.verify();
  });

  it('should open the read-only all-steps sheet in zen-drawer with numbers, labels, timer badge, and text, and close it via Escape', async () => {
    const { el, fixture, httpTesting, store } = await setup();

    click(el, 'cooking-all-steps-button');
    await fixture.whenStable();

    const sheet = el.querySelector<HTMLDialogElement>('zen-drawer dialog.zen-drawer');
    expect(sheet).not.toBeNull();
    expect(sheet?.hasAttribute('open')).toBe(true);
    expect(sheet?.getAttribute('data-side')).toBe('right');

    const steps = el.querySelectorAll('[data-testid="cooking-sheet-step"]');
    expect(steps.length).toBe(3);
    expect(steps[0]?.textContent).toContain('Simmer sauce');
    expect(steps[0]?.textContent).toContain('6 min timer');
    expect(steps[0]?.textContent).toContain('10 ml Olive oil');
    expect(steps[2]?.textContent).toContain('Step 3');
    expect(steps[2]?.textContent).toContain('Serve hot with crusty bread.');

    expect(sheet?.querySelectorAll('button').length).toBe(1);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(store.isAllStepsOpen()).toBe(false);
    await new Promise(resolve => setTimeout(resolve, 400));
    expect(sheet?.hasAttribute('open')).toBe(false);

    httpTesting.verify();
  });

  it('should close the all-steps sheet via a backdrop click and the sheet close button', async () => {
    const { el, fixture, httpTesting, store } = await setup();

    click(el, 'cooking-all-steps-button');
    await fixture.whenStable();
    const drawerDialog = el.querySelector<HTMLDialogElement>('zen-drawer dialog.zen-drawer');
    expect(drawerDialog).not.toBeNull();
    // A pointerdown + click landing on the <dialog> backdrop itself dismisses ZenDrawer.
    const pdEvent = new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 });
    Object.defineProperty(pdEvent, 'target', { value: drawerDialog });
    drawerDialog?.dispatchEvent(pdEvent);
    const clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true });
    Object.defineProperty(clickEvent, 'target', { value: drawerDialog });
    drawerDialog?.dispatchEvent(clickEvent);
    await fixture.whenStable();
    expect(store.isAllStepsOpen()).toBe(false);
    expect(drawerDialog?.getAttribute('data-closing')).toBe('true');

    click(el, 'cooking-all-steps-button');
    await fixture.whenStable();
    expect(store.isAllStepsOpen()).toBe(true);
    click(el, 'cooking-sheet-close-button');
    await fixture.whenStable();
    expect(store.isAllStepsOpen()).toBe(false);
    expect(drawerDialog?.getAttribute('data-closing')).toBe('true');

    httpTesting.verify();
  });

  it('should jump via the step-progress strip and return with Back to Step X, keeping the first jump', async () => {
    const { el, fixture, httpTesting } = await setup();

    clickNth(el, 'cooking-strip-step', 2);
    await fixture.whenStable();
    expect(text(el, 'cooking-step-counter')).toBe('Step 3 of 3');
    expect(text(el, 'cooking-back-to-step-button')).toBe('Back to Step 1');

    clickNth(el, 'cooking-strip-step', 1);
    await fixture.whenStable();
    expect(text(el, 'cooking-back-to-step-button')).toBe('Back to Step 1');

    click(el, 'cooking-back-to-step-button');
    await fixture.whenStable();
    expect(text(el, 'cooking-step-counter')).toBe('Step 1 of 3: Simmer sauce');
    expect(el.querySelector('[data-testid="cooking-back-to-step-button"]')).toBeNull();

    httpTesting.verify();
  });

  it('should clear the Back to Step button when advancing sequentially after a strip jump', async () => {
    const { el, fixture, httpTesting } = await setup();

    clickNth(el, 'cooking-strip-step', 1);
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="cooking-back-to-step-button"]')).not.toBeNull();

    click(el, 'cooking-next-button');
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="cooking-back-to-step-button"]')).toBeNull();
    expect(text(el, 'cooking-step-counter')).toBe('Step 3 of 3');

    httpTesting.verify();
  });

  it('should step forward and backward with ArrowRight and ArrowLeft keyboard shortcuts', async () => {
    const { el, fixture, httpTesting } = await setup();

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await fixture.whenStable();
    expect(text(el, 'cooking-step-counter')).toBe('Step 2 of 3: Set eggs');

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    await fixture.whenStable();
    expect(text(el, 'cooking-step-counter')).toBe('Step 1 of 3: Simmer sauce');

    httpTesting.verify();
  });

  it('should ignore arrow navigation while the all-steps sheet is open and close it with Escape without exiting', async () => {
    const { el, fixture, httpTesting, navigateByUrlSpy, store } = await setup({ state: { returnTo: '/meal-plan' } });

    click(el, 'cooking-all-steps-button');
    await fixture.whenStable();

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await fixture.whenStable();
    expect(text(el, 'cooking-step-counter')).toBe('Step 1 of 3: Simmer sauce');
    expect(el.querySelector('zen-drawer dialog.zen-drawer')?.hasAttribute('open')).toBe(true);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(store.isAllStepsOpen()).toBe(false);
    expect(navigateByUrlSpy).not.toHaveBeenCalled();

    httpTesting.verify();
  });

  it('should exit cooking mode on Escape when no dialog is open', async () => {
    const { fixture, httpTesting, navigateByUrlSpy } = await setup({ state: { returnTo: '/meal-plan' } });

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();

    expect(navigateByUrlSpy).toHaveBeenCalledWith('/meal-plan');
    httpTesting.verify();
  });

  it('should show the loading state while the recipe request is pending', async () => {
    // `expectOne` consumes the pending request, so the test reuses the
    // `TestRequest` captured during setup instead of matching a second time.
    const { el, fixture, httpTesting, request } = await setup({ skipFlush: true });

    expect(el.querySelector('[data-testid="cooking-loading"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="cooking-step-text"]')).toBeNull();

    request.flush(recipe);
    await fixture.whenStable();

    expect(el.querySelector('[data-testid="cooking-loading"]')).toBeNull();
    expect(el.querySelector('[data-testid="cooking-step-text"]')).not.toBeNull();

    httpTesting.verify();
  });

  it('should render a clear error state with a working back button when the recipe is missing', async () => {
    const { el, fixture, httpTesting, navigateByUrlSpy } = await setup({
      error: { status: 404, statusText: 'Not Found' },
    });

    expect(el.querySelector('[data-testid="cooking-error"]')?.textContent).toContain('Recipe not found.');
    expect(el.querySelector('[data-testid="cooking-step-text"]')).toBeNull();

    click(el, 'cooking-error-back-button');
    await fixture.whenStable();
    // The missing recipe's own Kartka would 404 too, so Back falls back to the cookbook.
    expect(navigateByUrlSpy).toHaveBeenCalledWith('/recipes');

    httpTesting.verify();
  });
});
