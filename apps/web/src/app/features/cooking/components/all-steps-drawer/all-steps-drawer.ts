import { Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ZenIcon } from '@ui/icon';
import { CheckIcon, ClockIcon } from '@ui/icon/icons';

import type { SheetStepView } from '../../views/cooking-mode/cooking-mode.types';

@Component({
  selector: 'app-all-steps-drawer',
  imports: [TranslocoPipe, ZenIcon],
  templateUrl: './all-steps-drawer.html',
  styleUrl: './all-steps-drawer.scss',
})
export class AllStepsDrawer {
  readonly steps = input.required<readonly SheetStepView[]>();

  protected readonly checkIcon = CheckIcon;
  protected readonly clockIcon = ClockIcon;
}
