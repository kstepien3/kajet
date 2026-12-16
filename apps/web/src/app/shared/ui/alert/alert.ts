import { Component, input } from '@angular/core';

export type AlertVariant = 'danger' | 'warning' | 'info' | 'success';
export type AlertSize = 'sm' | 'md';

@Component({
  selector: 'zen-alert',
  templateUrl: './alert.html',
  styleUrl: './alert.scss',
  host: {
    '[attr.role]': 'role()',
    '[attr.data-variant]': 'variant()',
    '[attr.data-size]': 'size()',
  },
})
export class ZenAlert {
  readonly variant = input<AlertVariant>('info');
  readonly size = input<AlertSize>('md');
  readonly role = input<'alert' | 'status'>('alert');
}
