import { Component, inject, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ZEN_DIALOG_DATA, ZEN_DIALOG_REF, ZenDialogRef, ZenDialogService } from './dialog.service';

@Component({
  selector: 'zen-test-dialog-body',
  template: `
    <p class="dialog-message">{{ data.message }}</p>
    <button class="confirm-btn" type="button" (click)="confirm()">Confirm</button>
  `,
})
class TestDialogContent {
  readonly data = inject<{ message: string }>(ZEN_DIALOG_DATA);
  readonly #dialogRef = inject<ZenDialogRef<string>>(ZEN_DIALOG_REF);

  confirm(): void {
    this.#dialogRef.close('confirmed');
  }
}

@Component({
  selector: 'zen-test-inputs-dialog-body',
  template: `
    <p class="dialog-title">{{ title() }}</p>
  `,
})
class TestInputsDialogContent {
  readonly title = input.required<string>();
}

describe('ZenDialogService', () => {
  function setup() {
    TestBed.configureTestingModule({});
    const service = TestBed.inject(ZenDialogService);
    return { service };
  }

  it('should open a dynamic component inside native dialog and resolve result when closed via ref', async () => {
    const { service } = setup();

    const ref = service.open(TestDialogContent, {
      header: 'Dynamic header',
      description: 'Dynamic description',
      size: 'sm',
      data: { message: 'Hello dialog' },
    });

    const dialog = document.body.querySelector('dialog[zen-dialog]');
    expect(dialog).not.toBeNull();
    expect(dialog?.getAttribute('aria-label')).toBe('Dynamic header');
    expect(dialog?.querySelector('.dialog-message')?.textContent).toBe('Hello dialog');

    dialog?.querySelector<HTMLButtonElement>('.confirm-btn')?.click();
    const result = await ref.closed;

    expect(result).toBe('confirmed');
    expect(document.body.querySelector('dialog[zen-dialog]')).toBeNull();
  });

  it('should resolve undefined and clean up DOM when close button is clicked', async () => {
    const { service } = setup();

    const ref = service.open(TestDialogContent, {
      header: 'Closable dialog',
      closeLabel: 'Close test dialog',
      data: { message: 'Dismiss me' },
    });

    const closeBtn = document.body.querySelector<HTMLButtonElement>('dialog[zen-dialog] .zen-dialog-close');
    expect(closeBtn?.getAttribute('aria-label')).toBe('Close test dialog');
    closeBtn?.click();

    const result = await ref.closed;
    expect(result).toBeUndefined();
    expect(document.body.querySelector('dialog[zen-dialog]')).toBeNull();
  });

  it('should bind options.inputs directly to the content component inputs', () => {
    const { service } = setup();

    const ref = service.open(TestInputsDialogContent, {
      header: 'Inputs dialog',
      inputs: { title: 'Bound via inputs' },
    });

    const dialog = document.body.querySelector('dialog[zen-dialog]');
    expect(dialog?.querySelector('.dialog-title')?.textContent).toBe('Bound via inputs');
    ref.close();
  });
});
