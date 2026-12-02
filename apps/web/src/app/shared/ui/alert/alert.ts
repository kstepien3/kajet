import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type AlertVariant = 'danger' | 'warning' | 'info' | 'success';
export type AlertSize = 'sm' | 'md';

@Component({
  selector: 'zen-alert',
  template: `
    <div class="zen-alert-icon-slot">
      <ng-content select="[alert-icon]" />
    </div>
    <div class="zen-alert-content">
      <div class="zen-alert-title-slot">
        <ng-content select="[alert-title]" />
      </div>
      <div class="zen-alert-body">
        <ng-content />
      </div>
    </div>
    <div class="zen-alert-action-slot">
      <ng-content select="[alert-action]" />
    </div>
  `,
  styleUrl: './alert.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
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
