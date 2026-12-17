import { NgComponentOutlet } from '@angular/common';
import { Component, type Injector, input, output, signal, type Type } from '@angular/core';

import { ZenDialog } from './dialog';
import type { ZenDialogOptions } from './dialog.types';

@Component({
  selector: 'zen-dialog-host',
  imports: [ZenDialog, NgComponentOutlet],
  templateUrl: './dialog-host.html',
})
export class ZenDialogHost {
  readonly contentComponent = input.required<Type<unknown>>();
  readonly contentInjector = input.required<Injector>();
  readonly options = input.required<ZenDialogOptions>();
  readonly closed = output<void>();

  readonly isOpen = signal(true);

  protected handleOpenChange(open: boolean): void {
    this.isOpen.set(open);
    if (!open) this.closed.emit();
  }
}
