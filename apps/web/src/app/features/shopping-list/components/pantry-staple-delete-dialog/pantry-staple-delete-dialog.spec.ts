import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { ZEN_DIALOG_REF, ZenDialogRef } from '@ui/dialog';

import { PantryStapleDeleteDialog } from './pantry-staple-delete-dialog';

function setup() {
  const closeSpy = vi.fn();
  const dialogRef = new ZenDialogRef(new Promise<boolean>(() => undefined), closeSpy);
  TestBed.configureTestingModule({
    imports: [PantryStapleDeleteDialog],
    providers: [{ provide: ZEN_DIALOG_REF, useValue: dialogRef }],
  });

  const fixture = TestBed.createComponent(PantryStapleDeleteDialog);
  fixture.componentRef.setInput('name', 'Olive oil');
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement, closeSpy };
}

afterEach(() => {
  TestBed.resetTestingModule();
});

describe('PantryStapleDeleteDialog', () => {
  it('should interpolate the staple name into the confirmation body', () => {
    const { el } = setup();
    expect(el.textContent).toContain('Olive oil');
  });

  it('should resolve true when the delete action is confirmed', () => {
    const { el, closeSpy } = setup();
    el.querySelector<HTMLButtonElement>('[data-testid="pantry-delete-confirm"]')?.click();
    expect(closeSpy).toHaveBeenCalledWith(true);
  });

  it('should resolve false when the dialog is cancelled', () => {
    const { el, closeSpy } = setup();
    el.querySelector<HTMLButtonElement>('[data-testid="pantry-delete-cancel"]')?.click();
    expect(closeSpy).toHaveBeenCalledWith(false);
  });
});
