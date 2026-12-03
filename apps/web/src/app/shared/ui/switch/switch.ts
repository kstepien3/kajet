import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

import { ZenFormControl } from '../form-control';
import { ZenHint } from '../hint';
import { ZenLabel } from '../label';

@Component({
  selector: 'zen-switch',
  imports: [ZenHint, ZenLabel],
  templateUrl: './switch.html',
  styleUrl: './switch.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.data-label-position]': 'labelPosition()',
  },
})
export class ZenSwitch extends ZenFormControl<boolean> {
  readonly value = model(false);
  readonly labelPosition = input<'start' | 'end'>('end');
  readonly ariaLabel = input<string>('');

  onKeyDown(event: KeyboardEvent): void {
    switch (event.key) {
      case 'Enter':
      case ' ': {
        event.preventDefault();
        this.onInput(!this.value());
        break;
      }
      case 'ArrowRight': {
        this.onInput(true);
        break;
      }
      case 'ArrowLeft': {
        this.onInput(false);
        break;
      }
    }
  }
}
