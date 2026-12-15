import { Component, input } from '@angular/core';

@Component({
  selector: 'zen-segmented',
  template: '<ng-content />',
  styleUrl: './segmented.scss',
  host: {
    '[attr.data-columns]': 'columns()',
  },
})
export class ZenSegmented {
  readonly columns = input<2 | 3 | 'auto'>('auto');
}
