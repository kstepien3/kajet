import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import type { PantryStaple } from '@kajet/shared-contracts';
import { ZEN_DIALOG_REF, ZenDialogRef } from '@ui/dialog';

import { ShoppingListStore } from '../../store/shopping-list.store';
import { createMockPantryStaple, createMockShoppingListResponse } from '../../testing/mock-shopping-list';
import { PantryStapleFormDialog } from './pantry-staple-form-dialog';

function setup(staple: PantryStaple | null = null) {
  const closeSpy = vi.fn();
  const dialogRef = new ZenDialogRef(new Promise<void>(() => undefined), closeSpy);
  TestBed.configureTestingModule({
    imports: [PantryStapleFormDialog],
    providers: [provideHttpClient(), provideHttpClientTesting(), { provide: ZEN_DIALOG_REF, useValue: dialogRef }],
  });

  const fixture = TestBed.createComponent(PantryStapleFormDialog);
  const httpTesting = TestBed.inject(HttpTestingController);

  // Mirror the real page: the store is hydrated, so a save's silent re-fetch actually fires.
  const store = TestBed.inject(ShoppingListStore);
  store.hydrate();
  httpTesting
    .expectOne(req => req.method === 'GET' && req.url === '/api/shopping-list')
    .flush(createMockShoppingListResponse());
  httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/pantry-staples').flush([]);

  fixture.componentRef.setInput('staple', staple);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement, httpTesting, closeSpy };
}

function setInput(el: HTMLElement, testId: string, value: string): void {
  const input = el.querySelector<HTMLInputElement>(`[data-testid="${testId}"] input`);
  expect(input).not.toBeNull();
  if (!input) throw new Error(`Expected the ${testId} input`);
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

afterEach(() => {
  TestBed.resetTestingModule();
});

describe('PantryStapleFormDialog', () => {
  it('should keep save disabled until the name has content in add mode', async () => {
    const { fixture, el } = setup();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(el.querySelector<HTMLButtonElement>('[data-testid="pantry-staple-save"]')?.disabled).toBe(true);

    setInput(el, 'pantry-staple-name', 'Olive oil');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(el.querySelector<HTMLButtonElement>('[data-testid="pantry-staple-save"]')?.disabled).toBe(false);
  });

  it('should POST the typed fields on submit in add mode and close the dialog', async () => {
    const { fixture, el, httpTesting, closeSpy } = setup();
    fixture.detectChanges();
    await fixture.whenStable();

    setInput(el, 'pantry-staple-name', 'Olive oil');
    const aisleSelect = el.querySelector<HTMLSelectElement>('[data-testid="pantry-staple-aisle"] select');
    if (aisleSelect) {
      aisleSelect.value = 'other';
      aisleSelect.dispatchEvent(new Event('change'));
    }
    setInput(el, 'pantry-staple-quantity', '2');
    fixture.detectChanges();
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="pantry-staple-save"]')?.click();
    await fixture.whenStable();

    const request = httpTesting.expectOne(req => req.method === 'POST' && req.url === '/api/pantry-staples');
    expect(request.request.body).toMatchObject({ name: 'Olive oil', aisle: 'other', defaultQuantity: 2 });
    request.flush(createMockPantryStaple({ name: 'Olive oil' }));

    // The store toasts and silently re-fetches list and pantry after the save.
    httpTesting
      .expectOne(req => req.method === 'GET' && req.url === '/api/shopping-list')
      .flush(createMockShoppingListResponse());
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/pantry-staples').flush([]);
    await fixture.whenStable();

    expect(closeSpy).toHaveBeenCalled();
    httpTesting.verify();
  });

  it('should seed the fields from the staple and PATCH on submit in edit mode', async () => {
    const staple = createMockPantryStaple({
      name: 'Olive oil',
      aisle: 'other',
      defaultQuantity: 500,
      defaultUnit: 'ml',
    });
    const { fixture, el, httpTesting, closeSpy } = setup(staple);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(el.querySelector<HTMLInputElement>('[data-testid="pantry-staple-name"] input')?.value).toBe('Olive oil');
    expect(el.querySelector<HTMLInputElement>('[data-testid="pantry-staple-quantity"] input')?.value).toBe('500');

    setInput(el, 'pantry-staple-name', 'Extra virgin olive oil');
    fixture.detectChanges();
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="pantry-staple-save"]')?.click();
    await fixture.whenStable();

    const request = httpTesting.expectOne(
      req => req.method === 'PATCH' && req.url === `/api/pantry-staples/${staple.id}`
    );
    expect(request.request.body).toMatchObject({
      name: 'Extra virgin olive oil',
      aisle: 'other',
      defaultQuantity: 500,
    });
    request.flush({ ...staple, name: 'Extra virgin olive oil' });

    httpTesting
      .expectOne(req => req.method === 'GET' && req.url === '/api/shopping-list')
      .flush(createMockShoppingListResponse());
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/pantry-staples').flush([]);
    await fixture.whenStable();

    expect(closeSpy).toHaveBeenCalled();
    httpTesting.verify();
  });

  it('should close without persisting when cancel is clicked', async () => {
    const { fixture, el, httpTesting, closeSpy } = setup();
    fixture.detectChanges();
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="pantry-staple-cancel"]')?.click();
    await fixture.whenStable();

    expect(closeSpy).toHaveBeenCalled();
    httpTesting.verify();
  });
});
