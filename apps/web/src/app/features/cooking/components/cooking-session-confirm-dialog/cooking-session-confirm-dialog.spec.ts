import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ZEN_DIALOG_DATA, ZEN_DIALOG_REF } from '@ui/dialog';
import { vi } from 'vitest';

import { CookingSessionConfirmDialog } from './cooking-session-confirm-dialog';

describe('CookingSessionConfirmDialog', () => {
  function setup(data: unknown) {
    const closeSpy = vi.fn();
    TestBed.configureTestingModule({
      imports: [CookingSessionConfirmDialog],
      providers: [
        provideZonelessChangeDetection(),
        { provide: ZEN_DIALOG_DATA, useValue: data },
        { provide: ZEN_DIALOG_REF, useValue: { close: closeSpy } },
      ],
    });

    const fixture = TestBed.createComponent(CookingSessionConfirmDialog);
    fixture.detectChanges();
    return { el: fixture.nativeElement as HTMLElement, closeSpy };
  }

  it('should render the danger accept button and resolve true when a confirm label is provided', () => {
    const { el, closeSpy } = setup({ body: 'Replace the running session?', confirmLabel: 'Start and discard' });

    const accept = el.querySelector<HTMLButtonElement>('[data-testid="cooking-session-confirm-accept-button"]');
    expect(accept).not.toBeNull();
    expect(accept?.textContent).toContain('Start and discard');
    expect(el.querySelector('.confirm-dialog-message')?.textContent).toContain('Replace the running session?');

    accept?.click();
    expect(closeSpy).toHaveBeenCalledWith(true);
  });

  it('should use a custom cancel label and the given confirm color when provided', () => {
    const { el, closeSpy } = setup({
      body: 'Step 1 (Simmer sauce) still has 04:02 left.',
      confirmLabel: 'Continue anyway',
      cancelLabel: 'Wait / stay',
      confirmColor: 'primary',
    });

    const cancel = el.querySelector('[data-testid="cooking-session-confirm-cancel-button"]');
    expect(cancel?.textContent).toContain('Wait / stay');
    const accept = el.querySelector<HTMLButtonElement>('[data-testid="cooking-session-confirm-accept-button"]');
    expect(accept?.getAttribute('data-color')).toBe('primary');

    accept?.click();
    expect(closeSpy).toHaveBeenCalledWith(true);
  });

  it('should default to the COMMON.CANCEL label and the danger confirm color', () => {
    const { el } = setup({ body: 'Replace the running session?', confirmLabel: 'Start and discard' });

    expect(el.querySelector('[data-testid="cooking-session-confirm-cancel-button"]')?.textContent).toContain('Cancel');
    expect(el.querySelector('[data-testid="cooking-session-confirm-accept-button"]')?.getAttribute('data-color')).toBe(
      'danger'
    );
  });

  it('should render both actions at the lg Parents Test size', () => {
    const { el } = setup({ body: 'Replace the running session?', confirmLabel: 'Start and discard' });

    expect(el.querySelector('[data-testid="cooking-session-confirm-cancel-button"]')?.getAttribute('data-size')).toBe(
      'lg'
    );
    expect(el.querySelector('[data-testid="cooking-session-confirm-accept-button"]')?.getAttribute('data-size')).toBe(
      'lg'
    );
  });

  it('should hide the accept button and keep Cancel working when the confirm label is empty', () => {
    const { el, closeSpy } = setup({ body: 'Replace the running session?', confirmLabel: '' });

    // Malformed dialog data must never resolve a destructive action through a blank button.
    expect(el.querySelector('[data-testid="cooking-session-confirm-accept-button"]')).toBeNull();

    const cancel = el.querySelector<HTMLButtonElement>('[data-testid="cooking-session-confirm-cancel-button"]');
    expect(cancel).not.toBeNull();
    cancel?.click();
    expect(closeSpy).toHaveBeenCalledWith(false);
  });

  it('should fall back to an empty body with a Cancel-only action set for malformed data', () => {
    const { el, closeSpy } = setup(null);

    expect(el.querySelector('[data-testid="cooking-session-confirm-accept-button"]')).toBeNull();
    expect(el.querySelector('[data-testid="cooking-session-confirm-cancel-button"]')).not.toBeNull();
    expect(el.querySelector('.confirm-dialog-message')?.textContent).toBe('');

    el.querySelector<HTMLButtonElement>('[data-testid="cooking-session-confirm-cancel-button"]')?.click();
    expect(closeSpy).toHaveBeenCalledWith(false);
  });
});
