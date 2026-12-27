import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import type { MealPlanEntryResponse } from '@kajet/shared-contracts';
import { ZenDialogRef } from '@ui/dialog';
import { vi } from 'vitest';

import { AudioCueService } from '@/features/cooking';
import { createMockRecipe } from '@/features/recipes/testing/mock-recipe';

import { CompoundMealBuilderDialogService } from '../../services/compound-meal-builder-dialog.service';
import { SwapAndSuggestDialogService } from '../../services/swap-and-suggest-dialog.service';
import { MealPlanStore } from '../../store/meal-plan.store';
import { createMockCompoundEntry } from '../../testing/mock-meal-plan-entry';
import { CompoundMealCard } from './compound-meal-card';

const GOULASH = createMockRecipe({ title: 'Beef goulash' });
const SLAW = createMockRecipe({ title: 'Coleslaw' });

describe('CompoundMealCard', () => {
  async function setup(entryOverrides: Partial<MealPlanEntryResponse> = {}, isMacroMode = false) {
    const openSwap = vi.fn();
    await TestBed.configureTestingModule({
      imports: [CompoundMealCard],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: SwapAndSuggestDialogService, useValue: { openSwap } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(CompoundMealCard);
    fixture.componentRef.setInput('entry', createMockCompoundEntry(entryOverrides));
    fixture.componentRef.setInput('recipesById', {});
    fixture.componentRef.setInput('isMacroMode', isMacroMode);
    fixture.componentRef.setInput('planDate', '2026-12-14');
    fixture.detectChanges();
    await fixture.whenStable();

    return {
      fixture,
      el: fixture.nativeElement as HTMLElement,
      httpTesting: TestBed.inject(HttpTestingController),
      store: TestBed.inject(MealPlanStore),
      openSwap,
    };
  }

  function click(el: HTMLElement, testId: string): void {
    const button = el.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`);
    expect(button).not.toBeNull();
    button?.click();
  }

  it('should render badge, title, steppers, and hide macros in Simple Mode', async () => {
    const { el, httpTesting } = await setup();

    expect(el.querySelector('[data-testid="compound-badge"]')?.textContent?.trim()).toBe('Compound meal (3)');
    expect(el.querySelector('[data-testid="compound-title"]')?.textContent?.trim()).toBe('Beef goulash with sides');
    expect(el.querySelector('[data-testid="compound-cook-value"]')?.textContent?.trim()).toBe('2');
    const gramValues = Array.from(el.querySelectorAll('[data-testid="compound-gram-value"]')).map(node =>
      node.textContent?.trim()
    );
    expect(gramValues).toEqual(['200 g', '200 g', '150 g']);
    // Simple Mode hides every calorie/macro readout but keeps gram amounts readable.
    expect(el.textContent).not.toContain('kcal');
    httpTesting.verify();
  });

  it('should reveal total and per-component macros in Macro Mode', async () => {
    const { el, httpTesting } = await setup({}, true);

    expect(el.querySelectorAll('app-macro-pill').length).toBe(4);
    expect(el.textContent).toContain('kcal');
    httpTesting.verify();
  });

  it('should prefer live recipe macros over a stale stored snapshot for recipe-linked components', async () => {
    const recipe = createMockRecipe({
      cachedPerPortionMacros: { kcal: 240, proteinG: 9.8, carbsG: 37.8, fatG: 5.5 },
      unitConversions: { gramsPerPortion: 250 },
    });
    const entry = createMockCompoundEntry({
      components: [
        {
          id: 'comp-oats',
          label: 'Overnight Oats',
          eatGrams: 250,
          stepGrams: 25,
          recipeId: recipe.id,
          // Stale snapshot the live recipe macros must override — the API mapper's policy.
          macrosPer100g: { kcal: 1, proteinG: 1, carbsG: 1, fatG: 1 },
        },
      ],
    });
    const { fixture, el, httpTesting } = await setup({}, true);
    fixture.componentRef.setInput('entry', entry);
    fixture.componentRef.setInput('recipesById', { [recipe.id]: recipe });
    fixture.detectChanges();

    // Live: 240/9.8/37.8/5.5 per 250 g -> 96/3.92/15.12/2.2 per 100 g, x 2.5 portions = 240 kcal.
    // The stale snapshot would instead render 3 kcal.
    const pill = el.querySelector('[data-testid="compound-row-comp-oats"] app-macro-pill');
    expect(pill?.textContent).toContain('240 kcal');
    httpTesting.verify();
  });

  it('should step component grams through the store and clamp the decrease at the step', async () => {
    const entry = createMockCompoundEntry({
      components: [
        { id: 'comp-at-floor', label: 'At floor', eatGrams: 25, stepGrams: 25 },
        { id: 'comp-goulash', label: 'Beef goulash', eatGrams: 200, stepGrams: 50 },
      ],
    });
    const { fixture, el, httpTesting, store } = await setup();
    fixture.componentRef.setInput('entry', entry);
    fixture.detectChanges();

    const stepSpy = vi.spyOn(store, 'stepComponentGrams');
    const rows = el.querySelectorAll('[data-testid^="compound-row-"]');
    expect(rows.length).toBe(2);

    const atFloor = rows[0] as HTMLElement;
    const decrease = atFloor.querySelector<HTMLButtonElement>('[data-testid="compound-gram-decrease"]');
    expect(decrease?.disabled).toBe(true);

    const goulash = rows[1] as HTMLElement;
    goulash.querySelector<HTMLButtonElement>('[data-testid="compound-gram-increase"]')?.click();
    goulash.querySelector<HTMLButtonElement>('[data-testid="compound-gram-decrease"]')?.click();
    await fixture.whenStable();

    expect(stepSpy).toHaveBeenNthCalledWith(1, entry.id, 'comp-goulash', 1);
    expect(stepSpy).toHaveBeenNthCalledWith(2, entry.id, 'comp-goulash', -1);
    httpTesting.verify();
  });

  it('should step Cook Portions in 0.5 increments and disable the decrease at 0.5', async () => {
    const { fixture, el, httpTesting, store } = await setup();
    const stepSpy = vi.spyOn(store, 'stepCookPortions');

    el.querySelector<HTMLButtonElement>('[data-testid="compound-cook-increase"]')?.click();
    await fixture.whenStable();
    expect(stepSpy).toHaveBeenNthCalledWith(1, createMockCompoundEntry().id, 1);

    fixture.componentRef.setInput('entry', createMockCompoundEntry({ cookPortions: 0.5 }));
    fixture.detectChanges();
    expect(el.querySelector<HTMLButtonElement>('[data-testid="compound-cook-decrease"]')?.disabled).toBe(true);
    httpTesting.verify();
  });

  it('should disable Cook and show the helper hint when no component links a recipe', async () => {
    const { el, httpTesting } = await setup();

    const cook = el.querySelector<HTMLButtonElement>('[data-testid="compound-card-cook"]');
    expect(cook?.disabled).toBe(true);
    expect(el.querySelector('[data-testid="compound-cook-hint"]')?.textContent?.trim()).toBe(
      'No component links a recipe, so Cooking Mode is unavailable.'
    );
    httpTesting.verify();
  });

  it('should navigate directly to Cooking Mode when exactly one component links a recipe', async () => {
    const entry = createMockCompoundEntry({
      cookPortions: 1.5,
      components: [
        { id: 'comp-goulash', label: 'Beef goulash', eatGrams: 200, stepGrams: 50, recipeId: GOULASH.id },
        { id: 'comp-slaw', label: 'Coleslaw', eatGrams: 150, stepGrams: 25 },
      ],
    });
    const { fixture, el, httpTesting } = await setup();
    fixture.componentRef.setInput('entry', entry);
    fixture.componentRef.setInput('recipesById', { [GOULASH.id]: GOULASH });
    fixture.detectChanges();

    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const unlockSpy = vi.spyOn(TestBed.inject(AudioCueService), 'unlock').mockImplementation(() => undefined);

    click(el, 'compound-card-cook');
    await fixture.whenStable();

    expect(unlockSpy).toHaveBeenCalled();
    expect(navigateSpy).toHaveBeenCalledWith(['/cook', GOULASH.id], {
      state: { cookPortions: 1.5, returnTo: '/meal-plan?date=2026-12-14' },
    });
    // A single link navigates directly — no picker popover.
    expect(el.querySelector('[data-testid="compound-cook-picker"]')).toBeNull();
    expect(el.querySelector('[data-testid="compound-cook-hint"]')).toBeNull();
    httpTesting.verify();
  });

  it('should open the recipe picker for several linked recipes and navigate on pick', async () => {
    const entry = createMockCompoundEntry({
      components: [
        { id: 'comp-goulash', label: 'Beef goulash', eatGrams: 200, stepGrams: 50, recipeId: GOULASH.id },
        { id: 'comp-slaw', label: 'Coleslaw', eatGrams: 150, stepGrams: 25, recipeId: SLAW.id },
      ],
    });
    const { fixture, el, httpTesting } = await setup();
    fixture.componentRef.setInput('entry', entry);
    fixture.componentRef.setInput('recipesById', { [GOULASH.id]: GOULASH, [SLAW.id]: SLAW });
    fixture.detectChanges();

    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    vi.spyOn(TestBed.inject(AudioCueService), 'unlock').mockImplementation(() => undefined);

    click(el, 'compound-card-cook');
    await fixture.whenStable();

    const picker = el.querySelector('[data-testid="compound-cook-picker"]');
    expect(picker).not.toBeNull();
    const items = picker?.querySelectorAll('[data-testid="compound-cook-picker-item"]');
    expect(items?.length).toBe(2);

    (items?.[1] as HTMLButtonElement).click();
    await fixture.whenStable();

    expect(navigateSpy).toHaveBeenCalledWith(['/cook', SLAW.id], {
      state: { cookPortions: 2, returnTo: '/meal-plan?date=2026-12-14' },
    });
    expect(el.querySelector('[data-testid="compound-cook-picker"]')).toBeNull();
    httpTesting.verify();
  });

  it('should hide the components panel and disable Cook while eating out', async () => {
    const entry = createMockCompoundEntry({
      eatingOut: true,
      components: [{ id: 'comp-goulash', label: 'Beef goulash', eatGrams: 200, stepGrams: 50, recipeId: GOULASH.id }],
    });
    const { fixture, el, httpTesting } = await setup();
    fixture.componentRef.setInput('entry', entry);
    fixture.componentRef.setInput('recipesById', { [GOULASH.id]: GOULASH });
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="compound-eating-out-note"]')).not.toBeNull();
    expect(el.querySelector('.components-panel')).toBeNull();
    expect(el.querySelector<HTMLButtonElement>('[data-testid="compound-card-cook"]')?.disabled).toBe(true);
    // Eating Out explains the disabled Cook button even though a component links a recipe.
    expect(el.querySelector('[data-testid="compound-cook-hint"]')?.textContent?.trim()).toBe(
      'Cooking Mode is unavailable while this meal is marked as Eating Out.'
    );
    httpTesting.verify();
  });

  it('should render a Swap button beside Cook and open swap mode with the right args', async () => {
    const { el, fixture, httpTesting, openSwap } = await setup();
    const entry = createMockCompoundEntry();

    expect(el.querySelector('[data-testid="compound-card-swap"]')).not.toBeNull();

    click(el, 'compound-card-swap');
    await fixture.whenStable();

    expect(openSwap).toHaveBeenCalledWith('2026-12-14', entry.id, entry.slot);
    httpTesting.verify();
  });

  it('should keep Swap enabled on Eating Out compound cards', async () => {
    const { el, fixture, httpTesting, openSwap } = await setup();
    const entry = createMockCompoundEntry({ eatingOut: true });
    fixture.componentRef.setInput('entry', entry);
    fixture.detectChanges();

    const swapButton = el.querySelector<HTMLButtonElement>('[data-testid="compound-card-swap"]');
    expect(swapButton).not.toBeNull();
    expect(swapButton?.disabled).toBe(false);

    swapButton?.click();
    await fixture.whenStable();

    expect(openSwap).toHaveBeenCalledWith('2026-12-14', entry.id, entry.slot);
    httpTesting.verify();
  });

  it('should reopen the builder from More → Edit meal and remove through the store', async () => {
    const { el, httpTesting, store, fixture } = await setup();
    const openEditSpy = vi
      .spyOn(TestBed.inject(CompoundMealBuilderDialogService), 'openEdit')
      .mockImplementation(() => new ZenDialogRef<void>(Promise.resolve(undefined), () => undefined));
    const removeSpy = vi.spyOn(store, 'removeEntry');

    click(el, 'meal-more-button');
    await fixture.whenStable();
    click(el, 'meal-more-edit');
    await fixture.whenStable();
    expect(openEditSpy).toHaveBeenCalledTimes(1);

    click(el, 'meal-more-button');
    await fixture.whenStable();
    click(el, 'meal-more-remove');
    await fixture.whenStable();
    expect(removeSpy).toHaveBeenCalledWith(createMockCompoundEntry().id);
    httpTesting.verify();
  });
});
