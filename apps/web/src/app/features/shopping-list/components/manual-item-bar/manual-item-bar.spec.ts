import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, computed, inject, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import type { ShoppingListItem } from '@kajet/shared-contracts';

import type { ManualItemFormModel } from '../../models/manual-item.form';
import { ShoppingListStore } from '../../store/shopping-list.store';
import { createMockShoppingListItem, createMockShoppingListResponse } from '../../testing/mock-shopping-list';
import { ManualItemBar } from './manual-item-bar';

const MANUAL_ITEM_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

/** Mirrors the shell's wiring: the bar renders the store's editing item and owns the reset. */
@Component({
  imports: [ManualItemBar],
  template: `
    <app-manual-item-bar [item]="editingItem()" (cancelled)="onCancelled()" (submitted)="onSubmitted($event)" />
  `,
})
class BarHost {
  readonly store = inject(ShoppingListStore);
  readonly bar = viewChild(ManualItemBar);
  readonly submitted = vi.fn<(model: ManualItemFormModel) => void>();
  readonly cancelled = vi.fn<() => void>();

  readonly editingItem = computed<ShoppingListItem | null>(() => {
    const id = this.store.editingManualItemId();
    if (!id) return null;
    return this.store.items().find(item => item.id === id && item.isManual) ?? null;
  });

  constructor() {
    this.store.hydrate();
  }

  onSubmitted(model: ManualItemFormModel): void {
    this.submitted(model);
  }

  onCancelled(): void {
    this.cancelled();
    this.store.cancelEditingManualItem();
  }
}

describe('ManualItemBar', () => {
  function setup(): {
    fixture: ComponentFixture<BarHost>;
    el: HTMLElement;
    host: BarHost;
    store: InstanceType<typeof ShoppingListStore>;
    httpTesting: HttpTestingController;
    flushFetch: () => void;
  } {
    TestBed.configureTestingModule({
      imports: [BarHost],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    const fixture = TestBed.createComponent(BarHost);
    const httpTesting = TestBed.inject(HttpTestingController);
    const store = TestBed.inject(ShoppingListStore);

    const flushFetch = (): void => {
      httpTesting
        .expectOne(req => req.method === 'GET' && req.url === '/api/shopping-list')
        .flush(
          createMockShoppingListResponse({
            items: [
              createMockShoppingListItem({
                id: MANUAL_ITEM_ID,
                name: 'Milk',
                quantity: 2,
                unit: 'ml',
                aisle: 'dairy',
                isManual: true,
              }),
            ],
          })
        );
      httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/pantry-staples').flush([]);
    };

    fixture.detectChanges();
    flushFetch();

    const node = fixture.nativeElement;
    if (!(node instanceof HTMLElement)) throw new TypeError('BarHost fixture root is not an HTMLElement');
    return { fixture, el: node, host: fixture.componentInstance, store, httpTesting, flushFetch };
  }

  it('should keep submit disabled until the name has content', async () => {
    const { fixture, el } = setup();
    await fixture.whenStable();

    const submit = el.querySelector<HTMLButtonElement>('[data-testid="manual-item-submit"]');
    expect(submit?.disabled).toBe(true);

    const nameInput = el.querySelector<HTMLInputElement>('[data-testid="manual-item-name"] input');
    if (!nameInput) throw new Error('Expected the bar name input');
    nameInput.value = 'Milk';
    nameInput.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(el.querySelector<HTMLButtonElement>('[data-testid="manual-item-submit"]')?.disabled).toBe(false);
  });

  it('should emit the typed model on submit without touching http in add mode', async () => {
    const { fixture, el, host, httpTesting } = setup();
    await fixture.whenStable();

    const nameInput = el.querySelector<HTMLInputElement>('[data-testid="manual-item-name"] input');
    if (!nameInput) throw new Error('Expected the bar name input');
    nameInput.value = 'Sourdough loaf';
    nameInput.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="manual-item-submit"]')?.click();
    await fixture.whenStable();

    expect(host.submitted).toHaveBeenCalledWith({ name: 'Sourdough loaf', quantity: 1, unit: 'pcs', aisle: 'other' });
    httpTesting.verify();
  });

  it('should seed the fields, tint the bar, and open the options when editing starts', async () => {
    const { fixture, el, host, store } = setup();
    await fixture.whenStable();

    store.beginEditingManualItem(MANUAL_ITEM_ID);
    await fixture.whenStable();
    expect(host.editingItem()?.name).toBe('Milk');

    const bar = el.querySelector('[data-testid="manual-item-bar"]');
    expect(bar?.classList.contains('is-editing')).toBe(true);
    expect(el.querySelector('[data-testid="manual-item-cancel"]')).not.toBeNull();
    expect(el.querySelector<HTMLInputElement>('[data-testid="manual-item-name"] input')?.value).toBe('Milk');
    expect(el.querySelector<HTMLInputElement>('[data-testid="manual-item-quantity"] input')?.value).toBe('2');
    expect(el.querySelector('[data-testid="manual-item-options-toggle"]')?.getAttribute('aria-expanded')).toBe('true');
  });

  it('should emit the edited model and clear the fields when the bar leaves edit mode', async () => {
    const { fixture, el, host, store } = setup();
    await fixture.whenStable();

    store.beginEditingManualItem(MANUAL_ITEM_ID);
    await fixture.whenStable();

    const nameInput = el.querySelector<HTMLInputElement>('[data-testid="manual-item-name"] input');
    if (!nameInput) throw new Error('Expected the bar name input');
    nameInput.value = 'Oat milk';
    nameInput.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="manual-item-submit"]')?.click();
    await fixture.whenStable();

    expect(host.submitted).toHaveBeenCalledWith({ name: 'Oat milk', quantity: 2, unit: 'ml', aisle: 'dairy' });

    // The shell clears the editing id on success; the effect must restore add-mode fields.
    store.cancelEditingManualItem();
    await fixture.whenStable();

    expect(el.querySelector<HTMLInputElement>('[data-testid="manual-item-name"] input')?.value).toBe('');
    expect(el.querySelector('[data-testid="manual-item-cancel"]')).toBeNull();
  });

  it('should emit cancelled when the context cancel button is clicked', async () => {
    const { fixture, el, host, store } = setup();
    await fixture.whenStable();

    store.beginEditingManualItem(MANUAL_ITEM_ID);
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="manual-item-cancel"]')?.click();
    await fixture.whenStable();

    expect(host.cancelled).toHaveBeenCalled();
    expect(store.editingManualItemId()).toBeNull();
    expect(el.querySelector('[data-testid="manual-item-cancel"]')).toBeNull();
  });

  it('should toggle the options disclosure for the quantity, unit, and aisle fields', async () => {
    const { fixture, el } = setup();
    await fixture.whenStable();

    const form = el.querySelector('.manual-item-form');
    const toggle = el.querySelector<HTMLButtonElement>('[data-testid="manual-item-options-toggle"]');
    expect(form?.classList.contains('is-options-open')).toBe(false);

    toggle?.click();
    await fixture.whenStable();
    expect(form?.classList.contains('is-options-open')).toBe(true);

    toggle?.click();
    await fixture.whenStable();
    expect(form?.classList.contains('is-options-open')).toBe(false);
  });
});
