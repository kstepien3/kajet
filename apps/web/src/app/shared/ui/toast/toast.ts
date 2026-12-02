import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { ZenIcon } from '@ui/icon';
import { AlertCircleIcon, CheckCircle2Icon, InfoIcon, XIcon } from '@ui/icon/icons';

import { ZenToastService, type ZenToastVariant } from './toast.service';

@Component({
  selector: 'zen-toast',
  template: `
    <div aria-live="polite" class="zen-toast-stack">
      @for (item of toastService.items(); track item.id) {
        <div
          class="zen-toast-item"
          data-testid="zen-toast-item"
          [attr.data-variant]="item.variant"
          [attr.role]="item.variant === 'danger' ? 'alert' : 'status'"
        >
          <zen-icon class="zen-toast-icon" [icon]="iconFor(item.variant)" [size]="18" />
          <span class="zen-toast-message">{{ item.message }}</span>
          <button
            class="zen-toast-dismiss"
            data-testid="zen-toast-dismiss"
            type="button"
            [attr.aria-label]="dismissLabel()"
            (click)="toastService.dismiss(item.id)"
          >
            <zen-icon [icon]="closeIcon" [size]="18" />
          </button>
        </div>
      }
    </div>
  `,
  styleUrl: './toast.scss',
  imports: [ZenIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ZenToastContainer {
  readonly dismissLabel = input('Dismiss notification');
  protected readonly toastService = inject(ZenToastService);
  protected readonly closeIcon = XIcon;

  protected iconFor(variant: ZenToastVariant): string {
    switch (variant) {
      case 'success': {
        return CheckCircle2Icon;
      }
      case 'warning':
      case 'danger': {
        return AlertCircleIcon;
      }
      default: {
        return InfoIcon;
      }
    }
  }
}
