import { ChangeDetectionStrategy, Component, model } from '@angular/core';

import { ZenFormControl, ZenFormFeedback } from '../form-control';
import { ZenLabel } from '../label';

@Component({
  selector: 'zen-switch',
  imports: [ZenFormFeedback, ZenLabel],
  templateUrl: './switch.html',
  styleUrl: './switch.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ZenSwitch extends ZenFormControl<boolean> {
  readonly value = model(false);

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
