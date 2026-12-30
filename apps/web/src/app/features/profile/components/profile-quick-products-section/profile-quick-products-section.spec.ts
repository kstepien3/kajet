import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import type { ProductResponse } from '@kajet/shared-contracts';

import { ProfileQuickProductsSection } from './profile-quick-products-section';

const PROTEIN_BAR: ProductResponse = {
  id: '77777777-7777-4777-8777-777777777777',
  name: 'Protein bar',
  brand: null,
  aisle: 'other',
  source: 'personal',
  defaultUnit: 'pcs',
  gramsPerPiece: 100,
  macrosPer100g: { kcal: 210, proteinG: 20, carbsG: 18, fatG: 7 },
};

const LATTE: ProductResponse = {
  ...PROTEIN_BAR,
  id: '88888888-8888-4888-8888-888888888888',
  name: 'Latte',
  macrosPer100g: { kcal: 135, proteinG: 3, carbsG: 18, fatG: 5 },
};

describe('ProfileQuickProductsSection', () => {
  async function setup(products: readonly ProductResponse[] = [PROTEIN_BAR, LATTE]) {
    await TestBed.configureTestingModule({
      imports: [ProfileQuickProductsSection],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    const fixture = TestBed.createComponent(ProfileQuickProductsSection);
    const httpTesting = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    await fixture.whenStable();

    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/products').flush([...products]);
    await fixture.whenStable();

    return { fixture, el: fixture.nativeElement as HTMLElement, httpTesting };
  }

  function click(el: HTMLElement, testId: string): void {
    const button = el.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`);
    expect(button).not.toBeNull();
    button?.click();
  }

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('should list saved products with their per-serving kcal', async () => {
    const { el } = await setup();

    const rows = el.querySelectorAll('[data-testid="saved-product-row"]');
    expect(rows).toHaveLength(2);
    expect(rows[0]?.textContent).toContain('Protein bar');
    expect(rows[0]?.textContent).toContain('210');
    expect(rows[0]?.textContent).not.toContain('100 g');
  });

  it('should log a saved product to today as a quick entry with one tap', async () => {
    const { el, httpTesting } = await setup();

    click(el, 'saved-product-add');

    const req = httpTesting.expectOne(pending => pending.method === 'POST' && pending.url === '/api/meal-plans');
    expect(req.request.body).toMatchObject({
      slot: 'snack_other',
      quickMacros: PROTEIN_BAR.macrosPer100g,
      customLabel: 'Protein bar',
      saveQuickAsProduct: false,
    });
    expect(req.request.body.planDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    req.flush({
      id: '99999999-9999-4999-8999-999999999999',
      planDate: req.request.body.planDate,
      slot: 'snack_other',
      recipeId: null,
      entryKind: 'quick',
      cookPortions: 1,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      customLabel: 'Protein bar',
      quickMacros: PROTEIN_BAR.macrosPer100g,
      components: null,
      computedMacros: PROTEIN_BAR.macrosPer100g,
      createdAt: '2026-12-19T06:00:00.000Z',
      updatedAt: '2026-12-19T06:00:00.000Z',
      userId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      householdId: null,
    });
    httpTesting.verify();
  });

  it('should delete a saved product and drop it from the list', async () => {
    const { fixture, el, httpTesting } = await setup();

    click(el, 'saved-product-remove');

    const req = httpTesting.expectOne(`/api/products/${PROTEIN_BAR.id}`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable();

    const rows = el.querySelectorAll('[data-testid="saved-product-row"]');
    expect(rows).toHaveLength(1);
    expect(rows[0]?.textContent).toContain('Latte');
    httpTesting.verify();
  });

  it('should keep the product in the list when deletion fails', async () => {
    const { fixture, el, httpTesting } = await setup();

    click(el, 'saved-product-remove');

    httpTesting
      .expectOne(`/api/products/${PROTEIN_BAR.id}`)
      .flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();

    expect(el.querySelectorAll('[data-testid="saved-product-row"]')).toHaveLength(2);
    httpTesting.verify();
  });

  it('should show an empty-state note when there are no saved products', async () => {
    const { el, httpTesting } = await setup([]);

    expect(el.querySelector('[data-testid="saved-product-row"]')).toBeNull();
    expect(el.querySelector('[data-testid="saved-products-empty"]')).not.toBeNull();
    httpTesting.verify();
  });

  it('should label gram-based personal products per 100 g and scale non-100g pieces', async () => {
    const gramProduct: ProductResponse = {
      ...PROTEIN_BAR,
      id: '66666666-6666-4666-8666-666666666666',
      name: 'Greek yogurt',
      defaultUnit: 'g',
      gramsPerPiece: null,
      macrosPer100g: { kcal: 59, proteinG: 10, carbsG: 3.6, fatG: 0.4 },
    };
    const halfPieceProduct: ProductResponse = {
      ...PROTEIN_BAR,
      id: '55555555-5555-4555-8555-555555555555',
      name: 'Mini bar',
      defaultUnit: 'pcs',
      gramsPerPiece: 50,
      macrosPer100g: { kcal: 400, proteinG: 20, carbsG: 40, fatG: 16 },
    };

    const { el } = await setup([gramProduct, halfPieceProduct]);
    const rows = el.querySelectorAll('[data-testid="saved-product-row"]');
    expect(rows[0]?.textContent).toContain('59');
    expect(rows[0]?.textContent).toContain('100 g');
    expect(rows[0]?.textContent).not.toContain('1 pcs');
    expect(rows[1]?.textContent).toContain('200');
    expect(rows[1]?.textContent).toContain('1 pcs');
  });
});
