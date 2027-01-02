import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { PantryStapleDialogService } from '../../services/pantry-staple-dialog.service';
import { ShoppingListStore } from '../../store/shopping-list.store';
import { createMockPantryStaple, createMockShoppingListResponse } from '../../testing/mock-shopping-list';
import { PantryStaplesAccordion } from './pantry-staples-accordion';

describe('PantryStaplesAccordion', () => {
  function setup(staples = [createMockPantryStaple()]) {
    const openFormSpy = vi.fn();
    const confirmDeleteSpy = vi.fn<() => Promise<boolean>>();
    TestBed.configureTestingModule({
      imports: [PantryStaplesAccordion],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PantryStapleDialogService, useValue: { openForm: openFormSpy, confirmDelete: confirmDeleteSpy } },
      ],
    });

    const fixture = TestBed.createComponent(PantryStaplesAccordion);
    const httpTesting = TestBed.inject(HttpTestingController);
    const store = TestBed.inject(ShoppingListStore);

    store.hydrate();
    httpTesting
      .expectOne(req => req.method === 'GET' && req.url === '/api/shopping-list')
      .flush(createMockShoppingListResponse());
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/pantry-staples').flush(staples);

    return { fixture, el: fixture.nativeElement as HTMLElement, httpTesting, store, openFormSpy, confirmDeleteSpy };
  }

  function expand(el: HTMLElement): void {
    const toggle = el.querySelector<HTMLButtonElement>('[data-testid="pantry-toggle"]');
    expect(toggle).not.toBeNull();
    toggle?.click();
  }

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('should render collapsed by default with the staple count in the header', async () => {
    const { fixture, el } = setup([
      createMockPantryStaple(),
      createMockPantryStaple({ id: '22222222-2222-4222-8222-222222222222', name: 'Salt' }),
    ]);
    fixture.detectChanges();
    await fixture.whenStable();

    const toggle = el.querySelector<HTMLButtonElement>('[data-testid="pantry-toggle"]');
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
    expect(toggle?.textContent).toContain('(Pantry · 2)');
    expect(el.querySelector('[data-testid="pantry-body"]')).toBeNull();
  });

  it('should expand on toggle and list each staple with its aisle badge and meta', async () => {
    const { fixture, el } = setup([
      createMockPantryStaple({
        name: 'Olive oil',
        aisle: 'other',
        defaultQuantity: 500,
        defaultUnit: 'ml',
        isLow: true,
      }),
    ]);
    fixture.detectChanges();
    await fixture.whenStable();

    expand(el);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(el.querySelector('[data-testid="pantry-toggle"]')?.getAttribute('aria-expanded')).toBe('true');
    expect(el.querySelector('[data-testid="pantry-staple-name"]')?.textContent).toBe('Olive oil');
    expect(el.querySelector('[data-testid="pantry-staple-aisle"]')?.textContent?.trim()).toBe('Other');
    expect(el.querySelector('[data-testid="pantry-staple-quantity"]')?.textContent).toBe('500 ml');
    expect(el.querySelector('[data-testid="pantry-last-bought"]')?.textContent).toBe('Never bought');
    expect(el.querySelector('[data-testid="pantry-low-stock"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="pantry-on-list"]')).toBeNull();
  });

  it('should show the on-list badge with the current quantity and summed unit when the staple is on the list', async () => {
    const { fixture, el } = setup([
      createMockPantryStaple({ defaultUnit: 'tbsp', isOnList: true, onListQuantity: 115, onListUnit: 'ml' }),
    ]);
    fixture.detectChanges();
    await fixture.whenStable();

    expand(el);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(el.querySelector('[data-testid="pantry-on-list"]')?.textContent).toContain('On list · 115 ml');
  });

  it('should keep the add-staple action visible in the collapsed header', async () => {
    const { fixture, el, openFormSpy } = setup([]);
    fixture.detectChanges();
    await fixture.whenStable();

    const header = el.querySelector('[data-testid="pantry-accordion"]');
    const add = el.querySelector<HTMLButtonElement>('[data-testid="pantry-add-staple"]');
    expect(add).not.toBeNull();
    expect(header?.contains(add)).toBe(true);
    expect(el.querySelector('[data-testid="pantry-body"]')).toBeNull();

    add?.click();
    expect(openFormSpy).toHaveBeenCalledWith(null);
  });

  it('should open the add form and the edit form from their row actions', async () => {
    const staple = createMockPantryStaple();
    const { fixture, el, openFormSpy } = setup([staple]);
    fixture.detectChanges();
    await fixture.whenStable();

    expand(el);
    fixture.detectChanges();
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="pantry-add-staple"]')?.click();
    expect(openFormSpy).toHaveBeenCalledWith(null);

    el.querySelector<HTMLButtonElement>('[data-testid="pantry-edit-staple"]')?.click();
    expect(openFormSpy).toHaveBeenCalledWith(staple);
  });

  it('should add the staple to the list through the store with the anchor date', async () => {
    const staple = createMockPantryStaple();
    const { fixture, el, httpTesting, store } = setup([staple]);
    fixture.detectChanges();
    await fixture.whenStable();

    expand(el);
    fixture.detectChanges();
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="pantry-add-to-list"]')?.click();
    httpTesting
      .expectOne(req => req.method === 'POST' && req.url === `/api/pantry-staples/${staple.id}/add-to-list`)
      .flush({ ...staple, isLow: true });

    expect(store.pantryStaples()[0]?.isLow).toBe(false);
    httpTesting
      .expectOne(req => req.method === 'GET' && req.url === '/api/shopping-list')
      .flush(createMockShoppingListResponse());
    httpTesting
      .expectOne(req => req.method === 'GET' && req.url === '/api/pantry-staples')
      .flush([{ ...staple, isLow: true }]);
    await fixture.whenStable();
    expect(store.pantryStaples()[0]?.isLow).toBe(true);
    httpTesting.verify();
  });

  it('should delete only after the confirmation dialog resolves true', async () => {
    const staple = createMockPantryStaple();
    const { fixture, el, httpTesting, confirmDeleteSpy } = setup([staple]);
    fixture.detectChanges();
    await fixture.whenStable();

    expand(el);
    fixture.detectChanges();
    await fixture.whenStable();

    confirmDeleteSpy.mockResolvedValue(true);
    el.querySelector<HTMLButtonElement>('[data-testid="pantry-delete-staple"]')?.click();
    await fixture.whenStable();

    httpTesting
      .expectOne(req => req.method === 'DELETE' && req.url === `/api/pantry-staples/${staple.id}`)
      .flush(null, {
        status: 204,
        statusText: 'No Content',
      });
    httpTesting
      .expectOne(req => req.method === 'GET' && req.url === '/api/shopping-list')
      .flush(createMockShoppingListResponse());
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/pantry-staples').flush([]);
    await fixture.whenStable();
    httpTesting.verify();
  });

  it('should keep the staple when the confirmation dialog resolves false', async () => {
    const staple = createMockPantryStaple();
    const { fixture, el, store, httpTesting, confirmDeleteSpy } = setup([staple]);
    fixture.detectChanges();
    await fixture.whenStable();

    expand(el);
    fixture.detectChanges();
    await fixture.whenStable();

    confirmDeleteSpy.mockResolvedValue(false);
    el.querySelector<HTMLButtonElement>('[data-testid="pantry-delete-staple"]')?.click();
    await fixture.whenStable();

    expect(store.pantryStaples()).toEqual([staple]);
    httpTesting.verify();
  });

  it('should render the empty message when there are no staples', async () => {
    const { fixture, el } = setup([]);
    fixture.detectChanges();
    await fixture.whenStable();

    expand(el);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(el.querySelector('[data-testid="pantry-empty"]')?.textContent).toContain('No pantry staples yet');
  });
});
