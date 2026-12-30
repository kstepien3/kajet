import { Component, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { BellRingIcon, XIcon } from '@ui/icon/icons';

import type { TimerPillView } from '../../views/cooking-mode/cooking-mode.types';

/**
 * The Background Timer bar: one pill per started timer, ordered by step, with live countdowns.
 * A pill tap jumps to its step (acknowledging a finished one); the finished pill's ✕ dismisses
 * the entry as UI cleanup. The view owns the launch/acknowledge decisions through the outputs.
 */
@Component({
  selector: 'app-cooking-timer-bar',
  templateUrl: './cooking-timer-bar.html',
  styleUrl: './cooking-timer-bar.scss',
  imports: [TranslocoPipe, ZenButton, ZenIcon],
})
export class CookingTimerBar {
  readonly pills = input.required<readonly TimerPillView[]>();

  readonly pillJump = output<TimerPillView>();
  readonly pillDismiss = output<string>();

  protected readonly bellRingIcon = BellRingIcon;
  protected readonly xIcon = XIcon;
}
