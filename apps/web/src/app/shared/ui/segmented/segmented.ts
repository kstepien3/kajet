import { booleanAttribute, Component, input } from '@angular/core';

@Component({
  selector: 'zen-segmented',
  template: '<ng-content />',
  styleUrl: './segmented.scss',
  host: {
    '[attr.data-columns]': 'columns()',
    '[attr.data-surface]': 'surface()',
    '[attr.data-stack-mobile]': 'stackOnMobile() ? "" : null',
  },
})
export class ZenSegmented {
  readonly columns = input<2 | 3 | 'auto'>('auto');
  readonly surface = input<'muted' | 'sunken'>('muted');
  readonly stackOnMobile = input(false, { transform: booleanAttribute });
}
