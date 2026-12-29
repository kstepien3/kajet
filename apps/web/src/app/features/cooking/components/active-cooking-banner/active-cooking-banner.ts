import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';

import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { BellRingIcon, XIcon } from '@ui/icon/icons';

import type { UrgentTimerChipView } from '../../cooking-urgent-timer';

/**
 * The Active Cooking Banner: a compact docked card in the app shell's docking slot that
 * surfaces the persisted cooking session outside `/cook/:id` — recipe title, current step,
 * and the most-urgent Background Timer. The whole card taps back into Cooking Mode; the ✕
 * sibling emits `dismiss` so the shell opens the discard confirmation.
 */
@Component({
  selector: 'app-active-cooking-banner',
  templateUrl: './active-cooking-banner.html',
  styleUrl: './active-cooking-banner.scss',
  imports: [RouterLink, TranslocoPipe, ZenButton, ZenIcon],
})
export class ActiveCookingBanner {
  readonly cookLink = input.required<readonly string[]>();
  readonly title = input.required<string>();
  readonly stepText = input.required<string>();
  readonly timerChip = input<UrgentTimerChipView | null>(null);

  readonly dismiss = output<void>();

  protected readonly bellRingIcon = BellRingIcon;
  protected readonly xIcon = XIcon;
}
