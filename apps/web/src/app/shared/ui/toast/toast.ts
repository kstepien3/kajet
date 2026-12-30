import { Component, inject, input } from '@angular/core';

import { ZenIcon } from '@ui/icon';
import { AlertCircleIcon, CheckCircle2Icon, InfoIcon, XIcon } from '@ui/icon/icons';

import { ZenToastService, type ZenToastVariant } from './toast.service';

@Component({
  selector: 'zen-toast',
  templateUrl: './toast.html',
  styleUrl: './toast.scss',
  imports: [ZenIcon],
})
export class ZenToastContainer {
  readonly dismissLabel = input('Dismiss notification');
  protected readonly toastService = inject(ZenToastService);
  protected readonly closeIcon = XIcon;
  protected readonly variantIcons: Record<ZenToastVariant, string> = {
    info: InfoIcon,
    success: CheckCircle2Icon,
    warning: AlertCircleIcon,
    danger: AlertCircleIcon,
  };
}
