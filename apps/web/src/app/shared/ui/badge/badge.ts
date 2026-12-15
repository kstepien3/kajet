import { booleanAttribute, Component, input } from '@angular/core';

@Component({
  selector: 'zen-badge',
  template: '<ng-content />',
  styleUrl: './badge.scss',
  host: {
    '[attr.data-color]': 'color()',
    '[attr.data-variant]': 'variant()',
    '[attr.data-size]': 'size()',
    '[attr.data-borderless]': 'borderless() ? "" : null',
    '[attr.data-disabled]': 'disabled() ? "" : null',
  },
})
export class ZenBadge {
  readonly size = input<'sm' | 'md'>('md');
  readonly color = input<'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info'>('neutral');
  readonly variant = input<'solid' | 'outline' | 'filled' | 'ghost' | 'subtle'>('solid');
  readonly borderless = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });
}
