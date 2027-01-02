import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { ZenToastService } from '@ui/toast';

import { createMockShoppingListItem } from '../../testing/mock-shopping-list';
import { ShareShoppingListDialog } from './share-shopping-list-dialog';

function setup() {
  TestBed.configureTestingModule({
    imports: [ShareShoppingListDialog],
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });

  const fixture = TestBed.createComponent(ShareShoppingListDialog);
  fixture.componentRef.setInput('items', []);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

function previewOf(el: HTMLElement): string {
  return el.querySelector('[data-testid="share-preview"]')?.textContent ?? '';
}

const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
const originalShare = Object.getOwnPropertyDescriptor(navigator, 'share');

function restoreNavigatorProperty(name: 'clipboard' | 'share', descriptor: PropertyDescriptor | undefined): void {
  if (descriptor) {
    Object.defineProperty(navigator, name, descriptor);
  } else {
    Reflect.deleteProperty(navigator, name);
  }
}

afterEach(() => {
  restoreNavigatorProperty('clipboard', originalClipboard);
  restoreNavigatorProperty('share', originalShare);
  TestBed.resetTestingModule();
});

describe('ShareShoppingListDialog', () => {
  it('should preview the aisle-grouped plain text with the list title', async () => {
    const { fixture, el } = setup();
    fixture.componentRef.setInput('items', [
      createMockShoppingListItem({ name: 'Milk', aisle: 'dairy', quantity: 1000, unit: 'ml' }),
      createMockShoppingListItem({ name: 'Tomatoes', aisle: 'produce', quantity: 3, unit: 'pcs' }),
    ]);
    fixture.detectChanges();
    await fixture.whenStable();

    const preview = previewOf(el);
    expect(preview).toContain('Shopping List');
    expect(preview).toContain('Dairy');
    expect(preview).toContain('- Milk — 1 l');
    expect(preview).toContain('Produce');
    expect(preview).toContain('- Tomatoes — 3 pcs');
  });

  it('should drop checked items from the preview until the include-checked switch is on', async () => {
    const { fixture, el } = setup();
    fixture.componentRef.setInput('items', [
      createMockShoppingListItem({ name: 'Milk', aisle: 'dairy', checked: true }),
      createMockShoppingListItem({ name: 'Eggs', aisle: 'dairy', checked: false }),
    ]);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(previewOf(el)).not.toContain('Milk');
    expect(previewOf(el)).toContain('Eggs');

    const toggle = el.querySelector<HTMLButtonElement>('[data-testid="share-include-checked"] button');
    toggle?.click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(previewOf(el)).toContain('Milk');
  });

  it('should show the empty state and disable actions when nothing is shareable', async () => {
    const { fixture, el } = setup();
    fixture.componentRef.setInput('items', [createMockShoppingListItem({ checked: true })]);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(el.querySelector('[data-testid="share-empty"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="share-preview"]')).toBeNull();
    expect(el.querySelector<HTMLButtonElement>('[data-testid="share-copy"]')?.disabled).toBe(true);
  });

  it('should copy the preview text and toast success', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

    const { fixture, el } = setup();
    const toast = TestBed.inject(ZenToastService);
    const successSpy = vi.spyOn(toast, 'success');

    fixture.componentRef.setInput('items', [createMockShoppingListItem({ name: 'Milk', aisle: 'dairy' })]);
    fixture.detectChanges();
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="share-copy"]')?.click();
    await fixture.whenStable();

    expect(writeText).toHaveBeenCalledWith(previewOf(el));
    expect(successSpy).toHaveBeenCalledWith('Shopping list copied to clipboard');
  });

  it('should toast the copy failure when the clipboard rejects', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'));
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

    const { fixture, el } = setup();
    const toast = TestBed.inject(ZenToastService);
    const errorSpy = vi.spyOn(toast, 'error');

    fixture.componentRef.setInput('items', [createMockShoppingListItem({ name: 'Milk', aisle: 'dairy' })]);
    fixture.detectChanges();
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="share-copy"]')?.click();
    await fixture.whenStable();

    expect(errorSpy).toHaveBeenCalledWith('Could not copy the shopping list');
  });

  it('should toast the copy failure when navigator.clipboard is unavailable', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });

    const { fixture, el } = setup();
    const toast = TestBed.inject(ZenToastService);
    const errorSpy = vi.spyOn(toast, 'error');

    fixture.componentRef.setInput('items', [createMockShoppingListItem({ name: 'Milk', aisle: 'dairy' })]);
    fixture.detectChanges();
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="share-copy"]')?.click();
    await fixture.whenStable();

    expect(errorSpy).toHaveBeenCalledWith('Could not copy the shopping list');
  });

  it('should hide the Send button when navigator.share is unsupported', async () => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    const { fixture, el } = setup();
    fixture.componentRef.setInput('items', [createMockShoppingListItem({ name: 'Milk', aisle: 'dairy' })]);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(el.querySelector('[data-testid="share-send"]')).toBeNull();
  });

  it('should send via navigator.share and ignore a cancelled share sheet', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });

    const { fixture, el } = setup();
    const toast = TestBed.inject(ZenToastService);
    const errorSpy = vi.spyOn(toast, 'error');

    fixture.componentRef.setInput('items', [createMockShoppingListItem({ name: 'Milk', aisle: 'dairy' })]);
    fixture.detectChanges();
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="share-send"]')?.click();
    await fixture.whenStable();

    expect(share).toHaveBeenCalledWith({ title: 'Shopping List', text: previewOf(el) });
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('should stay silent when the share sheet is cancelled with AbortError', async () => {
    const abortError = new Error('Share canceled');
    abortError.name = 'AbortError';
    const share = vi.fn().mockRejectedValue(abortError);
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });

    const { fixture, el } = setup();
    const toast = TestBed.inject(ZenToastService);
    const errorSpy = vi.spyOn(toast, 'error');

    fixture.componentRef.setInput('items', [createMockShoppingListItem({ name: 'Milk', aisle: 'dairy' })]);
    fixture.detectChanges();
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="share-send"]')?.click();
    await fixture.whenStable();

    expect(errorSpy).not.toHaveBeenCalled();
  });
});
