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

  it('should render the manual add form above the aisle-grouped list', async () => {
    const { fixture, el } = setupShoppingListView({
      items: [createMockShoppingListItem({ aisle: 'dairy' })],
    });
    await fixture.whenStable();

    const form = el.querySelector('[data-testid="manual-item-form"]');
    const aisleCard = el.querySelector('[data-testid^="aisle-group-"]');
    if (!form || !aisleCard) throw new Error('Expected the manual item form and an aisle card');

    const sections = [...(el.querySelector('.shopping-list-page')?.children ?? [])];
    const formIndex = sections.findIndex(section => section.contains(form));
    const cardIndex = sections.findIndex(section => section.contains(aisleCard));
    expect(formIndex).toBeGreaterThanOrEqual(0);
    expect(cardIndex).toBeGreaterThan(formIndex);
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

  it('should render the empty header-actions hook without a Share button', async () => {
    const { fixture, el } = setupShoppingListView();
    await fixture.whenStable();

    const actions = el.querySelector('[data-testid="shopping-list-header-actions"]');
    expect(actions).not.toBeNull();
    expect(actions?.textContent?.trim()).toBe('');
    expect(el.textContent).not.toMatch(/share/i);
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
    const { fixture, el, flushFetch } = setupShoppingListView();
    await fixture.whenStable();

    const previous = el.querySelector<HTMLButtonElement>('[data-testid="week-previous"]');
    expect(previous?.disabled).toBe(true);

    el.querySelector<HTMLButtonElement>('[data-testid="week-next"]')?.click();
    await fixture.whenStable();
    flushFetch();

    expect(el.querySelector<HTMLButtonElement>('[data-testid="week-previous"]')?.disabled).toBe(false);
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

  it('should POST a manual item on form submit and refresh the list afterwards', async () => {
    const { fixture, el, httpTesting, store, flushFetch } = setupShoppingListView();
    await fixture.whenStable();

    const nameInput = el.querySelector<HTMLInputElement>('[data-testid="manual-item-name"] input');
    if (!nameInput) throw new Error('Expected the manual item name input');
    nameInput.value = 'Sourdough loaf';
    nameInput.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="manual-item-submit"]')?.click();
    await fixture.whenStable();

    const req = httpTesting.expectOne('/api/shopping-list/items');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      anchorDate: localDate(0),
      name: 'Sourdough loaf',
      quantity: 1,
      unit: 'pcs',
      aisle: 'other',
    });
    req.flush(
      createMockShoppingListItem({ id: '77777777-7777-4777-8777-777777777777', name: 'Sourdough loaf', isManual: true })
    );
    await fixture.whenStable();

    const created = createMockShoppingListItem({
      id: '77777777-7777-4777-8777-777777777777',
      name: 'Sourdough loaf',
      isManual: true,
    });
    flushFetch(createMockShoppingListResponse({ items: [created] }));
    expect(store.items()[0]?.name).toBe('Sourdough loaf');

    const clearedName = el.querySelector<HTMLInputElement>('[data-testid="manual-item-name"] input');
    expect(clearedName?.value).toBe('');
    const clearedQuantity = el.querySelector<HTMLInputElement>('[data-testid="manual-item-quantity"] input');
    expect(clearedQuantity?.value).toBe('1');
    httpTesting.verify();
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
