import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { ShareShoppingListDialogService } from './services/share-shopping-list-dialog.service';
import { createMockShoppingListItem, createMockShoppingListResponse, localDate } from './testing/mock-shopping-list';
import { clearSelectedDatesStorage } from './testing/selection-storage-cleanup';
import { setupShoppingListView } from './testing/shopping-list-view-harness';

describe('ShoppingListView', () => {
  afterEach(clearSelectedDatesStorage);

  it('should render the page title with the selected range, planned meals, and to-buy counts', async () => {
    const { fixture, el } = setupShoppingListView({
      items: [createMockShoppingListItem()],
      plannedMealsCount: 5,
    });
    await fixture.whenStable();

    expect(el.querySelector('[data-testid="shopping-list-title"]')?.textContent).toBe('Shopping List');
    const summary = el.querySelector('[data-testid="shopping-list-summary"]')?.textContent ?? '';
    expect(summary).toContain('5 planned meals');
    expect(summary).toContain('to buy: 1');
  });

  it('should emphasize the to-buy count in the header summary', async () => {
    const { fixture, el } = setupShoppingListView({
      items: [createMockShoppingListItem()],
    });
    await fixture.whenStable();

    const count = el.querySelector('[data-testid="shopping-list-to-buy-count"]');
    expect(count?.tagName).toBe('STRONG');
    expect(count?.textContent).toBe('1');
  });

  it('should open the share dialog with the current items from the header Share button', async () => {
    const { fixture, el } = setupShoppingListView({
      items: [createMockShoppingListItem({ name: 'Milk', aisle: 'dairy' })],
    });
    await fixture.whenStable();

    const shareDialog = TestBed.inject(ShareShoppingListDialogService);
    const openSpy = vi.spyOn(shareDialog, 'open');

    const shareButton = el.querySelector<HTMLButtonElement>('[data-testid="shopping-list-share"]');
    expect(shareButton).not.toBeNull();
    expect(shareButton?.textContent).toContain('Share');
    shareButton?.click();

    expect(openSpy).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ name: 'Milk' })]));
    openSpy.mockRestore();
  });

  it('should render the empty state card when the list has no items', async () => {
    const { fixture, el } = setupShoppingListView();
    await fixture.whenStable();

    expect(el.querySelector('[data-testid="shopping-list-empty"]')).not.toBeNull();
  });

  it('should hide empty aisles and render aisle cards in canonical order', async () => {
    const { fixture, el } = setupShoppingListView({
      items: [
        createMockShoppingListItem({ id: '11111111-1111-4111-8111-111111111111', name: 'Milk', aisle: 'dairy' }),
        createMockShoppingListItem({ id: '22222222-2222-4222-8222-222222222222', name: 'Tomatoes', aisle: 'produce' }),
      ],
    });
    await fixture.whenStable();

    const cards = [...el.querySelectorAll('[data-testid^="aisle-group-"]')].map(card =>
      card.getAttribute('data-testid')
    );
    expect(cards).toEqual(['aisle-group-produce', 'aisle-group-dairy']);
  });

  it('should render a category icon in every aisle header', async () => {
    const { fixture, el } = setupShoppingListView({
      items: [
        createMockShoppingListItem({ id: '11111111-1111-4111-8111-111111111111', name: 'Milk', aisle: 'dairy' }),
        createMockShoppingListItem({
          id: '22222222-2222-4222-8222-222222222222',
          name: 'Tomatoes',
          aisle: 'produce',
        }),
      ],
    });
    await fixture.whenStable();

    const cards = [...el.querySelectorAll('[data-testid^="aisle-group-"]')];
    expect(cards.length).toBe(2);
    for (const card of cards) {
      expect(card.querySelector('[data-testid="aisle-category-icon"]')).not.toBeNull();
    }
  });

  it('should collapse and re-expand an aisle card from its header toggle', async () => {
    const { fixture, el } = setupShoppingListView({
      items: [createMockShoppingListItem({ id: '11111111-1111-4111-8111-111111111111', name: 'Milk', aisle: 'dairy' })],
    });
    await fixture.whenStable();

    const card = el.querySelector('[data-testid="aisle-group-dairy"]');
    const toggle = card?.querySelector<HTMLButtonElement>('[data-testid="aisle-toggle"]');
    expect(toggle?.getAttribute('aria-expanded')).toBe('true');
    expect(card?.querySelector('[data-testid="aisle-rows"]')).not.toBeNull();

    toggle?.click();
    await fixture.whenStable();
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
    expect(card?.querySelector('[data-testid="aisle-rows"]')).toBeNull();
    expect(card?.classList.contains('is-collapsed')).toBe(true);

    toggle?.click();
    await fixture.whenStable();
    expect(toggle?.getAttribute('aria-expanded')).toBe('true');
    expect(card?.querySelector('[data-testid="aisle-rows"]')).not.toBeNull();
    expect(card?.classList.contains('is-collapsed')).toBe(false);
  });

  it('should sort checked items to the bottom of the aisle and dim them', async () => {
    const { fixture, el } = setupShoppingListView({
      items: [
        createMockShoppingListItem({
          id: '33333333-3333-4333-8333-333333333333',
          name: 'Checked Milk',
          aisle: 'dairy',
          checked: true,
        }),
        createMockShoppingListItem({
          id: '44444444-4444-4444-8444-444444444444',
          name: 'Fresh Milk',
          aisle: 'dairy',
        }),
      ],
    });
    await fixture.whenStable();

    const names = [...el.querySelectorAll('.item-name')].map(name => name.textContent);
    expect(names).toEqual(['Fresh Milk', 'Checked Milk']);

    const checkedRow = el.querySelector('.shopping-item-row.is-checked');
    expect(checkedRow?.querySelector('.item-name')?.textContent).toBe('Checked Milk');
  });

  it('should not render a Clear checked control', async () => {
    const { fixture, el } = setupShoppingListView({
      items: [createMockShoppingListItem({ checked: true })],
    });
    await fixture.whenStable();

    expect(el.querySelector('[data-testid="clear-checked"]')).toBeNull();
    expect(el.textContent).not.toMatch(/clear checked/i);
  });

  it('should show the days-selected chip only when the selection differs from the full week', async () => {
    const { fixture, el, flushFetch, httpTesting } = setupShoppingListView();
    await fixture.whenStable();

    expect(el.querySelector('[data-testid="days-selected-chip"]')).toBeNull();

    const firstDay = el.querySelector<HTMLButtonElement>('[data-testid="day-strip-day"]');
    firstDay?.click();
    await fixture.whenStable();
    flushFetch();

    const chip = el.querySelector('[data-testid="days-selected-chip"]');
    expect(chip?.textContent).toContain('6 days selected');

    firstDay?.click();
    await fixture.whenStable();
    flushFetch();

    expect(el.querySelector('[data-testid="days-selected-chip"]')).toBeNull();
    httpTesting.verify();
  });

  it('should show the days-selected chip for a stored selection of 7 non-default days', async () => {
    const { fixture, el } = setupShoppingListView({
      storedSelection: [
        localDate(30),
        localDate(31),
        localDate(32),
        localDate(33),
        localDate(34),
        localDate(35),
        localDate(36),
      ],
    });
    await fixture.whenStable();

    const chip = el.querySelector('[data-testid="days-selected-chip"]');
    expect(chip?.textContent).toContain('7 days selected');
  });

  it('should disable the previous week control at the anchor date and re-enable after paging forward', async () => {
    const { fixture, el, httpTesting } = setupShoppingListView();
    await fixture.whenStable();

    const previous = el.querySelector<HTMLButtonElement>('[data-testid="week-previous"]');
    expect(previous?.disabled).toBe(true);

    el.querySelector<HTMLButtonElement>('[data-testid="week-next"]')?.click();
    await fixture.whenStable();

    expect(el.querySelector<HTMLButtonElement>('[data-testid="week-previous"]')?.disabled).toBe(false);
    httpTesting.verify();
  });

  it('should promote gram and millilitre quantities in the item pill', async () => {
    const { fixture, el } = setupShoppingListView({
      items: [
        createMockShoppingListItem({
          id: '55555555-5555-4555-8555-555555555555',
          name: 'Flour',
          quantity: 1000,
          unit: 'g',
        }),
        createMockShoppingListItem({
          id: '66666666-6666-4666-8666-666666666666',
          name: 'Stock',
          quantity: 1500,
          unit: 'ml',
        }),
      ],
    });
    await fixture.whenStable();

    const pills = [...el.querySelectorAll('[data-testid="item-quantity"]')].map(pill => pill.textContent);
    expect(pills).toEqual(['1 kg', '1.5 l']);
  });

  it('should show the error alert with a retry action when the initial load fails', async () => {
    const { fixture, el, httpTesting } = setupShoppingListView({ failListRequest: true });
    await fixture.whenStable();

    const alert = el.querySelector('[data-testid="shopping-list-error-alert"]');
    expect(alert).not.toBeNull();
    expect(alert?.textContent).toContain('Could not load the shopping list');

    el.querySelector<HTMLButtonElement>('[data-testid="shopping-list-retry"]')?.click();
    await fixture.whenStable();
    httpTesting
      .expectOne(req => req.method === 'GET' && req.url === '/api/shopping-list')
      .flush(createMockShoppingListResponse({ items: [createMockShoppingListItem({ name: 'Bread' })] }));
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/pantry-staples').flush([]);
    await fixture.whenStable();

    expect(el.querySelector('[data-testid="shopping-list-error-alert"]')).toBeNull();
    expect(el.textContent).toContain('Bread');
    httpTesting.verify();
  });
});
