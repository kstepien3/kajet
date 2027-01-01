import { Component, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { ChevronLeftIcon, ChevronRightIcon } from '@ui/icon/icons';

@Component({
  selector: 'app-week-navigator',
  imports: [TranslocoPipe, ZenButton, ZenIcon],
  templateUrl: './week-navigator.html',
  styleUrl: './week-navigator.scss',
})
export class WeekNavigator {
  /** Formatted Monday-Sunday week range header (Intl `formatRange`). */
  readonly weekLabel = input.required<string>();
  readonly showToday = input(false);
  readonly disablePrevious = input(false);

  readonly previousWeek = output<void>();
  readonly nextWeek = output<void>();
  readonly goToToday = output<void>();

  protected readonly chevronLeftIcon = ChevronLeftIcon;
  protected readonly chevronRightIcon = ChevronRightIcon;
}
