import { ChangeDetectionStrategy, Component, effect, ElementRef, inject, input, model, untracked } from '@angular/core';
import { ZenIcon } from '@ui/icon';
import { XIcon } from '@ui/icon/icons';

type DialogSize = 'sm' | 'md' | 'lg' | 'xl' | 'full';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'dialog[zen-dialog]',
  template: `
    @if (header()) {
      <header class="zen-dialog-header">
        <div class="zen-dialog-header-text">
          <div class="zen-dialog-title-row">
            @if (icon(); as iconName) {
              <span class="zen-dialog-icon-badge">
                <zen-icon [icon]="iconName" [size]="18" />
              </span>
            }
            <h2>{{ header() }}</h2>
          </div>
          @if (description()) {
            <p class="zen-dialog-description">{{ description() }}</p>
          }
        </div>
        @if (closable()) {
          <button class="zen-dialog-close" type="button" [attr.aria-label]="closeLabel()" (click)="onClose()">
            <zen-icon [icon]="closeIcon" [size]="20" />
          </button>
        }
      </header>
    }
    <div class="zen-dialog-content">
      <ng-content />
    </div>
  `,
  styleUrl: './dialog.scss',
  imports: [ZenIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.aria-label]': 'header() || null',
    '[attr.data-size]': 'size()',
    '(close)': 'onClose()',
    '(cancel)': 'onCancel($event)',
    '(click)': 'onDialogClick($event)',
  },
})
export class ZenDialog {
  readonly open = model<boolean>(false);
  readonly header = input<string>('');
  readonly description = input<string>('');
  readonly icon = input<string | undefined>(undefined);
  readonly size = input<DialogSize>('md');
  readonly closable = input(true);
  readonly closeLabel = input<string>('Close dialog');
  readonly backdrop = input(true);
  readonly closeOnEscape = input(true);

  protected readonly closeIcon = XIcon;

  readonly #elementRef = inject<ElementRef<HTMLDialogElement>>(ElementRef);

  constructor() {
    effect(() => {
      const isOpen = this.open();
      const element = this.#elementRef.nativeElement;

      untracked(() => {
        if (isOpen) {
          if (typeof element.showModal === 'function') {
            if (!element.open) {
              element.showModal();
            }
          } else {
            element.setAttribute('open', '');
          }
        } else if (element.open) {
          if (typeof element.close === 'function') {
            element.close();
          } else {
            element.removeAttribute('open');
          }
        }
      });
    });
  }

  protected onDialogClick(event: MouseEvent): void {
    if (!this.backdrop()) return;

    if (event.target instanceof HTMLElement && event.target.tagName === 'DIALOG') {
      this.onClose();
    }
  }

  protected onCancel(event: Event): void {
    if (!this.closeOnEscape()) {
      event.preventDefault();
    }
  }

  protected onClose(): void {
    this.open.set(false);
  }
}
