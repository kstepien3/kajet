import { NgComponentOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, type Injector, input, output, signal, type Type } from '@angular/core';

import { ZenDialog } from './dialog';
import type { ZenDialogOptions } from './dialog.types';

@Component({
  selector: 'zen-dialog-host',
  imports: [ZenDialog, NgComponentOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog
      zen-dialog
      [backdrop]="options().backdrop ?? true"
      [closable]="options().closable ?? true"
      [closeLabel]="options().closeLabel ?? 'Close dialog'"
      [closeOnEscape]="options().closeOnEscape ?? true"
      [description]="options().description ?? ''"
      [header]="options().header ?? ''"
      [icon]="options().icon"
      [open]="isOpen()"
      [size]="options().size ?? 'md'"
      (openChange)="handleOpenChange($event)"
    >
      <ng-container *ngComponentOutlet="contentComponent(); injector: contentInjector()" />
    </dialog>
  `,
})
export class ZenDialogHost {
  readonly contentComponent = input.required<Type<unknown>>();
  readonly contentInjector = input.required<Injector>();
  readonly options = input.required<ZenDialogOptions>();
  readonly closed = output<void>();

  readonly isOpen = signal(true);

  protected handleOpenChange(open: boolean): void {
    this.isOpen.set(open);
    if (!open) {
      this.closed.emit();
    }
  }
}
