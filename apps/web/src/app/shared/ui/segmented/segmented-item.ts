import { booleanAttribute, Component, input } from '@angular/core';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'button[zen-segmented-item]',
  template: '<ng-content />',
  styleUrl: './segmented-item.scss',
  host: {
    '[attr.type]': 'type()',
    '[attr.data-active]': 'active() ? "" : null',
    '[attr.data-color]': 'color()',
    '[class.is-active]': 'active()',
  },
})
export class ZenSegmentedItem {
  readonly type = input<'button' | 'submit' | 'reset'>('button');
  readonly active = input(false, { transform: booleanAttribute });
  readonly color = input<'neutral' | 'primary' | 'success'>('neutral');
}
