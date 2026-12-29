import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import type { ProductResponse } from '@kajet/shared-contracts';

import { createMockMealPlanEntry } from '../../testing/mock-meal-plan-entry';
import { QuickKcalSection } from './quick-kcal-section';

const PRODUCT: ProductResponse = {
  id: '77777777-7777-4777-8777-777777777777',
  name: 'Protein bar',
  brand: null,
  aisle: 'other',
  source: 'personal',
  defaultUnit: 'pcs',
  gramsPerPiece: 100,
  macrosPer100g: { kcal: 210, proteinG: 20, carbsG: 18, fatG: 7 },
};

describe('QuickKcalSection', () => {
  async function setup(products: readonly ProductResponse[] = [PRODUCT]) {
    await TestBed.configureTestingModule({
      imports: [QuickKcalSection],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    const fixture = TestBed.createComponent(QuickKcalSection);
    fixture.componentRef.setInput('planDate', '2026-12-14');
    fixture.componentRef.setInput('slot', 'snack_other');
    const doneSpy = vi.spyOn(fixture.componentInstance.done, 'emit');
    const httpTesting = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    await fixture.whenStable();

    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/products').flush([...products]);
    await fixture.whenStable();

    return { fixture, el: fixture.nativeElement as HTMLElement, httpTesting, doneSpy };
  }

  function setNativeValue(el: HTMLElement, testId: string, value: string): void {
    const input = el.querySelector<HTMLInputElement>(`[data-testid="${testId}"] input`);
    expect(input).not.toBeNull();
    if (!input) return;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function click(el: HTMLElement, testId: string): void {
    const button = el.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`);
    expect(button).not.toBeNull();
    button?.click();
  }

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  function select(el: HTMLElement, testId: string): HTMLSelectElement | null {
    return el.querySelector<HTMLSelectElement>(`[data-testid="${testId}"] select`);
  }

  it('should render the manual form and the saved products list', async () => {
    const { el } = await setup();

    expect(el.querySelector('[data-testid="quick-kcal-form"]')).not.toBeNull();
    expect(select(el, 'quick-slot')?.value).toBe('snack_other');

    const row = el.querySelector('[data-testid="quick-product-row"]');
    expect(row).not.toBeNull();
    expect(row?.textContent).toContain('Protein bar');
    expect(row?.textContent).toContain('210');
  });

  it('should block submit and surface validation errors for a blank name', async () => {
    const { fixture, el, httpTesting } = await setup();

    setNativeValue(el, 'quick-kcal', '250');
    setNativeValue(el, 'quick-protein', '10');
    setNativeValue(el, 'quick-carbs', '25');
    setNativeValue(el, 'quick-fat', '10');
    click(el, 'quick-form-submit');
    await fixture.whenStable();

    httpTesting.expectNone(req => req.method === 'POST' && req.url === '/api/meal-plans');
    expect(el.textContent).toContain('required');
  });

  it('should POST a quick entry with saveQuickAsProduct and emit done', async () => {
    const { fixture, el, httpTesting, doneSpy } = await setup();

    setNativeValue(el, 'quick-name', 'Drożdżówka');
    setNativeValue(el, 'quick-kcal', '250');
    setNativeValue(el, 'quick-protein', '10');
    setNativeValue(el, 'quick-carbs', '25');
    setNativeValue(el, 'quick-fat', '10');
    click(el, 'quick-form-submit');

    const req = httpTesting.expectOne(pending => pending.method === 'POST' && pending.url === '/api/meal-plans');
    expect(req.request.body).toMatchObject({
      planDate: '2026-12-14',
      slot: 'snack_other',
      quickMacros: { kcal: 250, proteinG: 10, carbsG: 25, fatG: 10 },
      customLabel: 'Drożdżówka',
      saveQuickAsProduct: true,
    });
    req.flush(createMockMealPlanEntry({ entryKind: 'quick', recipeId: null }));
    await fixture.whenStable();

    expect(doneSpy).toHaveBeenCalled();
    httpTesting.verify();
  });

  it('should log a saved product with one tap using its snapshotted macros', async () => {
    const { fixture, el, httpTesting, doneSpy } = await setup();

    click(el, 'quick-product-row');

    const req = httpTesting.expectOne(pending => pending.method === 'POST' && pending.url === '/api/meal-plans');
    expect(req.request.body).toMatchObject({
      planDate: '2026-12-14',
      slot: 'snack_other',
      quickMacros: PRODUCT.macrosPer100g,
      customLabel: 'Protein bar',
      saveQuickAsProduct: false,
    });
    req.flush(createMockMealPlanEntry({ entryKind: 'quick', recipeId: null }));
    await fixture.whenStable();

    expect(doneSpy).toHaveBeenCalled();
    httpTesting.verify();
  });

  it('should search saved products through the API on search input', async () => {
    const { fixture, el, httpTesting } = await setup();

    setNativeValue(el, 'quick-product-search', 'latte');

    const req = httpTesting.expectOne(
      r => r.method === 'GET' && r.url === '/api/products' && r.params.get('search') === 'latte'
    );
    req.flush([]);
    await fixture.whenStable();

    expect(el.querySelector('[data-testid="quick-product-row"]')).toBeNull();
    expect(el.querySelector('[data-testid="quick-products-empty"]')).not.toBeNull();
    httpTesting.verify();
  });

  it('should display gram-based products per 100 g and scale non-100g piece products when logged', async () => {
    const gramProduct: ProductResponse = {
      ...PRODUCT,
      id: '66666666-6666-4666-8666-666666666666',
      name: 'Greek yogurt',
      defaultUnit: 'g',
      gramsPerPiece: null,
      macrosPer100g: { kcal: 59, proteinG: 10, carbsG: 3.6, fatG: 0.4 },
    };
    const miniBar: ProductResponse = {
      ...PRODUCT,
      id: '55555555-5555-4555-8555-555555555555',
      name: 'Mini bar',
      defaultUnit: 'pcs',
      gramsPerPiece: 50,
      macrosPer100g: { kcal: 400, proteinG: 20, carbsG: 40, fatG: 16 },
    };

    const { el, httpTesting } = await setup([gramProduct, miniBar]);
    const rows = el.querySelectorAll<HTMLButtonElement>('[data-testid="quick-product-row"]');
    expect(rows[0]?.textContent).toContain('100 g');
    expect(rows[0]?.textContent).not.toContain('1 pcs');
    expect(rows[1]?.textContent).toContain('200');
    expect(rows[1]?.textContent).toContain('1 pcs');

    rows[1]?.click();
    const req = httpTesting.expectOne(pending => pending.method === 'POST' && pending.url === '/api/meal-plans');
    expect(req.request.body.quickMacros).toEqual({ kcal: 200, proteinG: 10, carbsG: 20, fatG: 8 });
    req.flush(createMockMealPlanEntry({ entryKind: 'quick', recipeId: null }));
    httpTesting.verify();
  });
});
