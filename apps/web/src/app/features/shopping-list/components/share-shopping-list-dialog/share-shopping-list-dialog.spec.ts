import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { ZEN_DIALOG_REF } from '@ui/dialog';
import { ZenToastService } from '@ui/toast';

import { stubClipboard } from '../../testing/clipboard-stub';
import { ShareShoppingListDialog } from './share-shopping-list-dialog';

describe('ShareShoppingListDialog', () => {
  const cleanups: (() => void)[] = [];

  afterEach(() => {
    cleanups.splice(0).forEach(cleanup => cleanup());
  });

  function setup(inputs: { textWithoutChecked: string; textWithChecked: string }) {
    const closeSpy = vi.fn();
    TestBed.configureTestingModule({
      imports: [ShareShoppingListDialog],
      providers: [provideZonelessChangeDetection(), { provide: ZEN_DIALOG_REF, useValue: { close: closeSpy } }],
    });

    const fixture = TestBed.createComponent(ShareShoppingListDialog);
    fixture.componentRef.setInput('textWithoutChecked', inputs.textWithoutChecked);
    fixture.componentRef.setInput('textWithChecked', inputs.textWithChecked);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement, closeSpy };
  }

  it('should preview the unchecked-only text and swap to the full text from the switch', async () => {
    const { fixture, el } = setup({
      textWithoutChecked: 'DAIRY\n- Milk — 2 ml',
      textWithChecked: 'DAIRY\n- Milk — 2 ml\n- Checked Milk — 2 ml',
    });
    await fixture.whenStable();

    const preview = el.querySelector('[data-testid="share-dialog-preview"]');
    expect(preview?.textContent).toContain('- Milk — 2 ml');
    expect(preview?.textContent).not.toContain('Checked Milk');

    el.querySelector<HTMLElement>('[data-testid="share-dialog-include-checked"] button')?.click();
    await fixture.whenStable();

    expect(preview?.textContent).toContain('Checked Milk');
  });

  it('should toast an error and keep the dialog open when the clipboard is unavailable', async () => {
    const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    cleanups.push(() => {
      if (originalClipboard) Object.defineProperty(navigator, 'clipboard', originalClipboard);
    });
    delete (navigator as { clipboard?: unknown }).clipboard;
    const { fixture, el, closeSpy } = setup({
      textWithoutChecked: 'DAIRY\n- Milk — 2 ml',
      textWithChecked: 'DAIRY\n- Milk — 2 ml\n- Checked Milk — 2 ml',
    });
    const errorSpy = vi.spyOn(TestBed.inject(ZenToastService), 'error');
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="share-dialog-copy"]')?.click();
    await fixture.whenStable();

    expect(errorSpy).toHaveBeenCalledWith('Could not copy the shopping list');
    expect(closeSpy).not.toHaveBeenCalled();
  });

  it('should copy the previewed text, toast, and close the dialog', async () => {
    const clipboard = stubClipboard();
    cleanups.push(clipboard.restore);
    const { fixture, el, closeSpy } = setup({
      textWithoutChecked: 'DAIRY\n- Milk — 2 ml',
      textWithChecked: 'DAIRY\n- Milk — 2 ml\n- Checked Milk — 2 ml',
    });
    const successSpy = vi.spyOn(TestBed.inject(ZenToastService), 'success');
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="share-dialog-copy"]')?.click();
    await fixture.whenStable();

    expect(clipboard.writeText).toHaveBeenCalledWith('DAIRY\n- Milk — 2 ml');
    expect(successSpy).toHaveBeenCalledWith('Shopping list copied to the clipboard');
    expect(closeSpy).toHaveBeenCalled();
  });
});
