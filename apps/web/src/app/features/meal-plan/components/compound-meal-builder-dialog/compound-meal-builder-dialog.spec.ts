import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ZEN_DIALOG_REF, ZenDialogRef } from '@ui/dialog';
import { vi } from 'vitest';

import { createMockRecipe } from '@/features/recipes/testing/mock-recipe';

import type { CompoundMealBuilderData } from '../../models/compound-meal.types';
import { MealPlanStore } from '../../store/meal-plan.store';
import { createMockCompoundEntry } from '../../testing/mock-meal-plan-entry';
import { CompoundMealBuilderDialog } from './compound-meal-builder-dialog';

const RECIPE = createMockRecipe({
  title: 'Shakshuka with Feta',
  cachedPerPortionMacros: { kcal: 390, proteinG: 22, carbsG: 26, fatG: 21 },
  unitConversions: { gramsPerPortion: 340 },
});

describe('CompoundMealBuilderDialog', () => {
  const closeSpy = vi.fn();

  async function setup(config: CompoundMealBuilderData, weekToLoad?: string) {
    const dialogRef = new ZenDialogRef(new Promise<void>(() => undefined), closeSpy);
    await TestBed.configureTestingModule({
      imports: [CompoundMealBuilderDialog],
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: ZEN_DIALOG_REF, useValue: dialogRef }],
    }).compileComponents();

    const fixture = TestBed.createComponent(CompoundMealBuilderDialog);
    fixture.componentRef.setInput('config', config);
    const httpTesting = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    await fixture.whenStable();

    if (weekToLoad) TestBed.inject(MealPlanStore).loadWeek(weekToLoad);

    return { fixture, el: fixture.nativeElement as HTMLElement, httpTesting };
  }

  function inputValue(el: HTMLElement, testId: string): string {
    return el.querySelector<HTMLInputElement>(`[data-testid="${testId}"] input`)?.value ?? '';
  }

  function setNativeValue(el: HTMLElement, testId: string, value: string): void {
    const input = el.querySelector<HTMLInputElement>(`[data-testid="${testId}"] input`);
    expect(input).not.toBeNull();
    if (!input) return;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function selectValue(el: HTMLElement, testId: string): string {
    return el.querySelector<HTMLSelectElement>(`[data-testid="${testId}"] select`)?.value ?? '';
  }

  function selectOption(el: HTMLElement, testId: string, value: string): void {
    const select = el.querySelector<HTMLSelectElement>(`[data-testid="${testId}"] select`);
    expect(select).not.toBeNull();
    if (!select) return;
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function click(el: HTMLElement, testId: string): void {
    const button = el.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`);
    expect(button).not.toBeNull();
    button?.click();
  }

  it('should create a compound entry from a fully typed ad-hoc component', async () => {
    const { fixture, el, httpTesting } = await setup({ mode: 'create', planDate: '2026-12-14', slot: 'lunch_dinner' });
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/recipes').flush([]);
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/products').flush([]);

    setNativeValue(el, 'compound-component-label', 'Beef goulash');
    setNativeValue(el, 'compound-component-grams', '200');
    setNativeValue(el, 'compound-macro-kcal', '170');
    setNativeValue(el, 'compound-macro-protein', '16');
    setNativeValue(el, 'compound-macro-carbs', '6');
    setNativeValue(el, 'compound-macro-fat', '9');
    click(el, 'compound-save');
    await fixture.whenStable();

    const req = httpTesting.expectOne('/api/meal-plans');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      planDate: '2026-12-14',
      slot: 'lunch_dinner',
      components: [
        {
          id: expect.any(String),
          label: 'Beef goulash',
          eatGrams: 200,
          stepGrams: 25,
          aisle: 'other',
          macrosPer100g: { kcal: 170, proteinG: 16, carbsG: 6, fatG: 9 },
        },
      ],
      // Blank meal name falls back to the derived component-label default.
      customLabel: 'Beef goulash',
      cookPortions: 1,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      saveQuickAsProduct: false,
    });

    req.flush(createMockCompoundEntry());
    await fixture.whenStable();
    expect(closeSpy).toHaveBeenCalled();
    httpTesting.verify();
  });

  it('should block submit and surface the link-or-macros error for an untyped ad-hoc component', async () => {
    const { fixture, el, httpTesting } = await setup({ mode: 'create', planDate: '2026-12-14', slot: 'supper' });
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/recipes').flush([]);
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/products').flush([]);

    setNativeValue(el, 'compound-component-label', 'Mirror-image mystery');
    setNativeValue(el, 'compound-component-grams', '150');
    click(el, 'compound-save');
    await fixture.whenStable();

    expect(el.textContent).toContain('Pick a recipe or product, or enter macros per 100 g');
    expect(httpTesting.match(req => req.method === 'POST').length).toBe(0);
    expect(closeSpy).not.toHaveBeenCalled();
    httpTesting.verify();
  });

  it('should prefill label and per-100g macros when a Recipe is picked', async () => {
    const { fixture, el, httpTesting } = await setup({ mode: 'create', planDate: '2026-12-14', slot: 'breakfast' });
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/recipes').flush([RECIPE]);
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/products').flush([]);

    click(el, 'compound-source-recipe');
    fixture.detectChanges();
    selectOption(el, 'compound-recipe-picker', RECIPE.id);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(inputValue(el, 'compound-component-label')).toBe('Shakshuka with Feta');
    // 390 kcal per 340 g portion → 114.7 per 100 g, rounded for the input.
    expect(inputValue(el, 'compound-macro-kcal')).toBe('115');
    expect(el.querySelector('[data-testid="compound-macros-hint"]')).toBeNull();
    httpTesting.verify();
  });

  it('should show the manual-macros hint when the picked Recipe lacks per-portion macros', async () => {
    const bare = createMockRecipe({ cachedPerPortionMacros: null });
    const { fixture, el, httpTesting } = await setup({ mode: 'create', planDate: '2026-12-14', slot: 'breakfast' });
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/recipes').flush([bare]);
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/products').flush([]);

    click(el, 'compound-source-recipe');
    fixture.detectChanges();
    selectOption(el, 'compound-recipe-picker', bare.id);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(inputValue(el, 'compound-component-label')).toBe(bare.title);
    expect(el.querySelector('[data-testid="compound-macros-hint"]')).not.toBeNull();
    httpTesting.verify();
  });

  it('should clear the pick, label and aisle when the source switches', async () => {
    const { fixture, el, httpTesting } = await setup({ mode: 'create', planDate: '2026-12-14', slot: 'breakfast' });
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/recipes').flush([]);
    httpTesting
      .expectOne(req => req.method === 'GET' && req.url === '/api/products')
      .flush([
        {
          id: '22222222-2222-4222-8222-222222222222',
          name: 'Greek yogurt',
          brand: 'Falum',
          aisle: 'dairy',
          source: 'personal',
          defaultUnit: 'g',
          gramsPerPiece: null,
          macrosPer100g: { kcal: 66, proteinG: 4, carbsG: 6, fatG: 2 },
        },
      ]);

    click(el, 'compound-source-product');
    fixture.detectChanges();
    selectOption(el, 'compound-product-picker', '22222222-2222-4222-8222-222222222222');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(selectValue(el, 'compound-component-aisle')).toBe('dairy');
    expect(inputValue(el, 'compound-component-label')).toBe('Greek yogurt (Falum)');

    click(el, 'compound-source-adhoc');
    fixture.detectChanges();

    expect(inputValue(el, 'compound-component-label')).toBe('');
    expect(selectValue(el, 'compound-component-aisle')).toBe('other');
    expect(el.querySelector('[data-testid="compound-product-picker"]')).toBeNull();
    httpTesting.verify();
  });

  it('should add component rows and keep the remove button disabled at one row', async () => {
    const { fixture, el } = await setup({ mode: 'create', planDate: '2026-12-14', slot: 'snack_other' });

    const removeButton = () => el.querySelector<HTMLButtonElement>('[data-testid="compound-remove-component"]');
    expect(removeButton()?.disabled).toBe(true);

    click(el, 'compound-add-component');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(el.querySelectorAll('[data-testid^="compound-component-row-"]').length).toBe(2);
    expect(removeButton()?.disabled).toBe(false);
  });

  it('should prepopulate from a compound entry and PATCH the full components array on save', async () => {
    const entry = createMockCompoundEntry();
    const { fixture, el, httpTesting } = await setup({ mode: 'edit', entry }, '2026-12-14');
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/recipes').flush([]);
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/products').flush([]);
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/meal-plans').flush([entry]);
    await fixture.whenStable();

    // Three stored rows, prefilled with their saved labels and grams.
    expect(el.querySelectorAll('[data-testid^="compound-component-row-"]').length).toBe(3);
    expect(inputValue(el, 'compound-component-label')).toBe('Beef goulash');
    expect(inputValue(el, 'compound-meal-label')).toBe('Beef goulash with sides');

    setNativeValue(el, 'compound-component-grams', '250');
    click(el, 'compound-save');
    await fixture.whenStable();

    const req = httpTesting.expectOne(`/api/meal-plans/${entry.id}`);
    expect(req.request.method).toBe('PATCH');
    const body = req.request.body as { components: { id: string; eatGrams: number }[]; customLabel: string };
    expect(body.components).toHaveLength(3);
    expect(body.components[0]).toMatchObject({ id: 'comp-goulash', eatGrams: 250 });
    expect(body.customLabel).toBe('Beef goulash with sides');

    const saved = {
      ...entry,
      components: (entry.components ?? []).map(component =>
        component.id === 'comp-goulash' ? { ...component, eatGrams: 250 } : component
      ),
    };
    req.flush(saved);
    await fixture.whenStable();
    expect(closeSpy).toHaveBeenCalled();
    httpTesting.verify();
  });
});
