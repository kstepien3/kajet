import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';

import { AuthStore, createMockUserProfile } from '@/core';
import { AudioCueService } from '@/features/cooking';
import { createMockRecipe } from '@/features/recipes/testing/mock-recipe';
import type { UserProfile } from '@kajet/shared-contracts';

import { SwapAndSuggestDialogService } from '../../services/swap-and-suggest-dialog.service';
import { MealPlanStore } from '../../store/meal-plan.store';
import { createMockDeletedRecipeEntry, createMockMealPlanEntry } from '../../testing/mock-meal-plan-entry';
import { MealCard } from './meal-card';

describe('MealCard', () => {
  const recipe = createMockRecipe({ title: 'Shakshuka with Feta', baseServings: 2 });
  const entry = createMockMealPlanEntry({ recipeId: recipe.id, cookPortions: 2, eatPortions: 1 });

  async function setup(profileOverrides?: Partial<UserProfile>, entryOverrides = {}) {
    const openSwap = vi.fn();
    await TestBed.configureTestingModule({
      imports: [MealCard],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: SwapAndSuggestDialogService, useValue: { openSwap } },
      ],
    }).compileComponents();

    const authStore = TestBed.inject(AuthStore);
    const httpTesting = TestBed.inject(HttpTestingController);
    const hydratePromise = firstValueFrom(authStore.hydrateSession());
    httpTesting.expectOne('/api/auth/me').flush(createMockUserProfile(profileOverrides));
    await hydratePromise;

    const fixture = TestBed.createComponent(MealCard);
    fixture.componentRef.setInput('entry', { ...entry, ...entryOverrides });
    fixture.componentRef.setInput('recipe', recipe);
    fixture.componentRef.setInput('isMacroMode', (profileOverrides?.appMode ?? 'simple') === 'macro');
    fixture.componentRef.setInput('planDate', '2026-12-14');
    fixture.detectChanges();
    await fixture.whenStable();

    return {
      fixture,
      el: fixture.nativeElement as HTMLElement,
      httpTesting,
      store: TestBed.inject(MealPlanStore),
      openSwap,
    };
  }

  it('should render the dual-portion card and hide Eat Portions in Simple Mode', async () => {
    const { el, httpTesting } = await setup({ appMode: 'simple' });

    expect(el.querySelector('[data-testid="meal-card-title"]')?.textContent?.trim()).toBe('Shakshuka with Feta');
    expect(el.querySelector('[data-testid="meal-cook-value"]')?.textContent?.trim()).toContain('2');
    // Yield metadata is preserved at baseServings; piecesPerPortion appends the total piece count.
    expect(el.querySelector('[data-testid="meal-cook-value"]')?.textContent?.trim()).toBe('2 portions (2 pcs)');
    expect(el.querySelector('[data-testid="meal-eat-row"]')).toBeNull();
    expect(el.textContent).not.toContain('kcal');
    expect(el.querySelector('[data-testid="meal-card-cook"]')).not.toBeNull();
    httpTesting.verify();
  });

  it('should reveal Eat Portions and personal macros in Macro Mode', async () => {
    const { el, httpTesting } = await setup({ appMode: 'macro' });

    const eatRow = el.querySelector('[data-testid="meal-eat-row"]');
    expect(eatRow).not.toBeNull();
    expect(el.querySelector('[data-testid="meal-eat-value"]')?.textContent?.trim()).toBe('1 por.');
    expect(el.querySelector('[data-testid="macro-pill"]')?.textContent).toContain('390 kcal');
    httpTesting.verify();
  });

  it('should display direct non-portion Eat Units without double-converting', async () => {
    const { el, httpTesting } = await setup({ appMode: 'macro' }, { eatUnit: 'g', eatPortions: 350, cookPortions: 3 });

    expect(el.querySelector('[data-testid="meal-cook-value"]')?.textContent?.trim()).toBe('3 portions (3 pcs)');
    expect(el.querySelector('[data-testid="meal-eat-value"]')?.textContent?.trim()).toBe('350 g');
    httpTesting.verify();
  });

  it('should show a Macros unavailable badge in Macro Mode when computedMacros is null', async () => {
    const { el, httpTesting } = await setup({ appMode: 'macro' }, { computedMacros: null });

    expect(el.querySelector('[data-testid="meal-card-macros-unavailable"]')).not.toBeNull();
    httpTesting.verify();
  });

  it('should convert the eat amount when the Eat Unit select changes', async () => {
    const { fixture, el, httpTesting, store } = await setup({ appMode: 'macro' });
    const setEatUnitSpy = vi.spyOn(store, 'setEatUnit');

    // The mock recipe defines gramsPerPortion 340 and piecesPerPortion 1 — the select
    // offers portion / piece / g, and switching to grams converts 1 portion → 340 g,
    // snapped to the closest valid 50 g step (350 g) per ADR-0003.
    const select = el.querySelector<HTMLSelectElement>('[data-testid="meal-eat-unit-select"] select');
    expect(select).not.toBeNull();
    const options = Array.from(select?.querySelectorAll('option') ?? []).map(option => option.value);
    expect(options).toEqual(['portion', 'piece', 'g']);

    if (select) {
      select.value = 'g';
      select.dispatchEvent(new Event('change'));
    }
    await fixture.whenStable();

    expect(setEatUnitSpy).toHaveBeenCalledWith(entry.id, 'g', 350);
    httpTesting.verify();
  });

  it('should step Cook Portions through the store on stepper taps', async () => {
    const { el, httpTesting, store, fixture } = await setup();
    const stepSpy = vi.spyOn(store, 'stepCookPortions');

    el.querySelector<HTMLButtonElement>('[data-testid="meal-cook-increase"]')?.click();
    el.querySelector<HTMLButtonElement>('[data-testid="meal-cook-decrease"]')?.click();
    await fixture.whenStable();

    expect(stepSpy).toHaveBeenNthCalledWith(1, entry.id, 1);
    expect(stepSpy).toHaveBeenNthCalledWith(2, entry.id, -1);
    httpTesting.verify();
  });

  it('should disable Eating Out cards from portions and cooking', async () => {
    const { el, httpTesting } = await setup({ appMode: 'macro' }, { eatingOut: true });

    expect(el.querySelector('[data-testid="meal-card"]')?.classList.contains('is-eating-out')).toBe(true);
    expect(el.querySelector('[data-testid="meal-card-eating-out-note"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="meal-cook-value"]')).toBeNull();
    expect(el.querySelector<HTMLButtonElement>('[data-testid="meal-card-cook"]')?.disabled).toBe(true);
    httpTesting.verify();
  });

  it('should render a Swap button beside Cook in Simple Mode', async () => {
    const { el } = await setup({ appMode: 'simple' });
    expect(el.querySelector('[data-testid="meal-card-swap"]')).not.toBeNull();
  });

  it('should render a Swap button beside Cook in Macro Mode', async () => {
    const { el } = await setup({ appMode: 'macro' });
    expect(el.querySelector('[data-testid="meal-card-swap"]')).not.toBeNull();
  });

  it('should open swap mode with the plan date, entry id, and slot', async () => {
    const { el, fixture, httpTesting, openSwap } = await setup({ appMode: 'macro' });

    el.querySelector<HTMLButtonElement>('[data-testid="meal-card-swap"]')?.click();
    await fixture.whenStable();

    expect(openSwap).toHaveBeenCalledWith('2026-12-14', entry.id, entry.slot);
    httpTesting.verify();
  });

  it('should keep Swap enabled on Eating Out cards', async () => {
    const { el, fixture, httpTesting, openSwap } = await setup({ appMode: 'macro' }, { eatingOut: true });
    const swapButton = el.querySelector<HTMLButtonElement>('[data-testid="meal-card-swap"]');

    expect(swapButton).not.toBeNull();
    expect(swapButton?.disabled).toBe(false);

    swapButton?.click();
    await fixture.whenStable();

    expect(openSwap).toHaveBeenCalledWith('2026-12-14', entry.id, entry.slot);
    httpTesting.verify();
  });

  it('should not render Swap on deleted-recipe history rows', async () => {
    const deleted = createMockDeletedRecipeEntry();
    const { el, httpTesting } = await setup({ appMode: 'macro' }, { ...deleted });

    expect(el.querySelector('[data-testid="meal-card-swap"]')).toBeNull();
    httpTesting.verify();
  });

  it('should render deleted-recipe history rows read-only with Remove only', async () => {
    const deleted = createMockDeletedRecipeEntry();
    const { el, httpTesting } = await setup({ appMode: 'macro' }, { ...deleted });

    expect(el.querySelector('[data-testid="meal-card-title"]')?.textContent?.trim()).toBe("Grandma's cake");
    expect(el.querySelector('[data-testid="meal-card-cook"]')).toBeNull();
    expect(el.querySelector('[data-testid="meal-eat-row"]')).toBeNull();
    expect(el.querySelector('[data-testid="meal-card-remove"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="meal-more-button"]')).toBeNull();
    httpTesting.verify();
  });

  it('should launch Cooking Mode with the cookPortions and returnTo launch state', async () => {
    const { el, httpTesting, fixture } = await setup();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const unlockSpy = vi.spyOn(TestBed.inject(AudioCueService), 'unlock').mockImplementation(() => undefined);

    el.querySelector<HTMLButtonElement>('[data-testid="meal-card-cook"]')?.click();
    await fixture.whenStable();

    expect(unlockSpy).toHaveBeenCalled();
    expect(navigateSpy).toHaveBeenCalledWith(['/cook', recipe.id], {
      state: { cookPortions: 2, returnTo: '/meal-plan?date=2026-12-14' },
    });
    httpTesting.verify();
  });

  it('should remove the entry through the store from the More menu', async () => {
    const { el, httpTesting, store, fixture } = await setup();
    const removeSpy = vi.spyOn(store, 'removeEntry');

    el.querySelector<HTMLButtonElement>('[data-testid="meal-more-button"]')?.click();
    await fixture.whenStable();
    el.querySelector<HTMLButtonElement>('[data-testid="meal-more-remove"]')?.click();
    await fixture.whenStable();

    expect(removeSpy).toHaveBeenCalledWith(entry.id);
    httpTesting.verify();
  });
});
