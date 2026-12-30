import { createMockShoppingListItem } from '../../testing/mock-shopping-list';
import { clearSelectedDatesStorage } from '../../testing/selection-storage-cleanup';
import { makeSource, setupShoppingListView, SOURCE_ITEM_ID } from '../../testing/shopping-list-view-harness';

const MERGED_ITEM_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const MANUAL_ITEM_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

describe('ShoppingItemRow', () => {
  afterEach(clearSelectedDatesStorage);

  it('should expand a merged row to reveal every source with quantities and plan dates', async () => {
    const { fixture, el } = setupShoppingListView({
      items: [
        createMockShoppingListItem({
          id: MERGED_ITEM_ID,
          name: 'Flour',
          quantity: 1000,
          unit: 'g',
          aisle: 'dry_goods',
          sources: [
            makeSource({ label: 'Monday dinner', quantity: 500, planDate: '2026-12-28' }),
            makeSource({ kind: 'compound', label: 'Pan Bread', quantity: 2, unit: 'tbsp', planDate: '2026-12-29' }),
          ],
        }),
      ],
    });
    await fixture.whenStable();

    const toggle = el.querySelector<HTMLButtonElement>('[data-testid="item-sources-toggle"]');
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector('[data-testid="item-sources"]')).toBeNull();

    toggle?.click();
    await fixture.whenStable();

    expect(toggle?.getAttribute('aria-expanded')).toBe('true');
    const sources = el.querySelectorAll('[data-testid="item-sources"] .source-row');
    expect(sources).toHaveLength(2);
    expect(sources[0]?.textContent).toContain('Monday dinner');
    expect(sources[0]?.textContent).toContain('500 g');
    expect(sources[1]?.textContent).toContain('Pan Bread');
    expect(sources[1]?.querySelector('[data-testid="source-quantity"]')?.textContent).toBe('2 tbsp');
    expect(sources[0]?.textContent).toContain('Dec 28');

    toggle?.click();
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="item-sources"]')).toBeNull();
  });

  it('should delete an individual manual source contribution with a DELETE request', async () => {
    const { fixture, el, httpTesting, flushFetch } = setupShoppingListView({
      items: [
        createMockShoppingListItem({
          id: MERGED_ITEM_ID,
          name: 'Flour',
          aisle: 'dry_goods',
          sources: [
            makeSource({ label: 'Monday dinner' }),
            makeSource({
              kind: 'manual',
              label: 'Flour',
              planDate: '2026-12-28',
              shoppingListItemId: SOURCE_ITEM_ID,
            }),
          ],
        }),
      ],
    });
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="item-sources-toggle"]')?.click();
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="source-delete"]')?.click();
    await fixture.whenStable();

    const req = httpTesting.expectOne(`/api/shopping-list/items/${SOURCE_ITEM_ID}`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable();

    flushFetch();
    httpTesting.verify();
  });

  it('should inline-edit a manual item and PATCH the change', async () => {
    const { fixture, el, httpTesting, flushFetch } = setupShoppingListView({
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
    });
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="item-edit"]')?.click();
    await fixture.whenStable();

    const row = el.querySelector('[data-testid="shopping-item-row"]');
    const nameInput = row?.querySelector<HTMLInputElement>('[data-testid="manual-item-name"] input');
    if (!nameInput) throw new Error('Expected the inline edit name input');
    expect(nameInput.value).toBe('Milk');

    nameInput.value = 'Oat milk';
    nameInput.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    row?.querySelector<HTMLButtonElement>('[data-testid="manual-item-submit"]')?.click();
    await fixture.whenStable();

    const req = httpTesting.expectOne(`/api/shopping-list/items/${MANUAL_ITEM_ID}`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ name: 'Oat milk', quantity: 2, unit: 'ml', aisle: 'dairy', checked: undefined });
    req.flush(createMockShoppingListItem({ id: MANUAL_ITEM_ID, name: 'Oat milk', isManual: true }));
    await fixture.whenStable();

    expect(el.querySelector('[data-testid="shopping-item-row"] [data-testid="manual-item-form"]')).toBeNull();

    flushFetch();
    httpTesting.verify();
  });

  it('should cancel the inline edit form without requesting anything', async () => {
    const { fixture, el, httpTesting } = setupShoppingListView({
      items: [createMockShoppingListItem({ id: MANUAL_ITEM_ID, name: 'Milk', isManual: true, aisle: 'dairy' })],
    });
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="item-edit"]')?.click();
    await fixture.whenStable();
    el.querySelector<HTMLButtonElement>('[data-testid="manual-item-cancel"]')?.click();
    await fixture.whenStable();

    expect(el.querySelector('[data-testid="shopping-item-row"] [data-testid="manual-item-form"]')).toBeNull();
    httpTesting.verify();
  });

  it('should delete a manual item with a DELETE request and refresh the list', async () => {
    const { fixture, el, httpTesting, flushFetch } = setupShoppingListView({
      items: [createMockShoppingListItem({ id: MANUAL_ITEM_ID, name: 'Milk', isManual: true, aisle: 'dairy' })],
    });
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="item-delete"]')?.click();
    await fixture.whenStable();

    const req = httpTesting.expectOne(`/api/shopping-list/items/${MANUAL_ITEM_ID}`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable();

    flushFetch();
    httpTesting.verify();
  });

  it('should toggle the check state when tapping the row body away from its controls', async () => {
    const { fixture, el, httpTesting } = setupShoppingListView({
      items: [createMockShoppingListItem({ id: MANUAL_ITEM_ID, name: 'Milk', isManual: true, aisle: 'dairy' })],
    });
    await fixture.whenStable();

    el.querySelector<HTMLElement>('.row-main .item-name')?.click();
    await fixture.whenStable();

    const req = httpTesting.expectOne(`/api/shopping-list/items/${MANUAL_ITEM_ID}`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ checked: true });
    req.flush(
      createMockShoppingListItem({ id: MANUAL_ITEM_ID, name: 'Milk', isManual: true, aisle: 'dairy', checked: true })
    );
    await fixture.whenStable();

    expect(el.querySelector('.shopping-item-row.is-checked')).not.toBeNull();
    httpTesting.verify();
  });

  it('should expose the merged-source count on the expand toggle accessible name', async () => {
    const { fixture, el } = setupShoppingListView({
      items: [
        createMockShoppingListItem({
          id: MERGED_ITEM_ID,
          name: 'Flour',
          aisle: 'dry_goods',
          sources: [
            makeSource({ label: 'Monday dinner' }),
            makeSource({ kind: 'compound', label: 'Pan Bread', planDate: '2026-12-29' }),
          ],
        }),
      ],
    });
    await fixture.whenStable();

    const toggle = el.querySelector<HTMLButtonElement>('[data-testid="item-sources-toggle"]');
    expect(toggle?.getAttribute('aria-label')).toContain('2 sources');

    toggle?.click();
    await fixture.whenStable();
    expect(toggle?.getAttribute('aria-label')).toContain('Hide sources');
  });

  it('should toggle checked optimistically and PATCH the item', async () => {
    const { fixture, el, httpTesting } = setupShoppingListView({
      items: [createMockShoppingListItem({ id: MANUAL_ITEM_ID, name: 'Milk', aisle: 'dairy' })],
    });
    await fixture.whenStable();

    const checkbox = el.querySelector<HTMLInputElement>('[data-testid="item-check"]');
    if (!checkbox) throw new Error('Expected the item checkbox');
    checkbox.click();
    await fixture.whenStable();

    const req = httpTesting.expectOne(`/api/shopping-list/items/${MANUAL_ITEM_ID}`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ checked: true });
    req.flush(createMockShoppingListItem({ id: MANUAL_ITEM_ID, name: 'Milk', aisle: 'dairy', checked: true }));
    await fixture.whenStable();

    expect(el.querySelector('.shopping-item-row.is-checked')).not.toBeNull();
    expect(checkbox.getAttribute('aria-label')).toBe('Mark as not bought');
    httpTesting.verify();
  });
});
