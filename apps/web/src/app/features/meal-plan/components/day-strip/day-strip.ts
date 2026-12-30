import { Component, input, output } from '@angular/core';

import { ZenButton } from '@ui/button';

/** One day cell of the 7-day strip: pre-formatted labels + planning state. */
export interface DayStripDay {
  readonly date: string;
  readonly weekdayLabel: string;
  readonly dayNumber: string;
  readonly isSelected: boolean;
  readonly isToday: boolean;
  readonly mealCount: number;
}

@Component({
  selector: 'app-day-strip',
  imports: [ZenButton],
  templateUrl: './day-strip.html',
  styleUrl: './day-strip.scss',
})
export class DayStrip {
  readonly days = input.required<readonly DayStripDay[]>();

  readonly daySelected = output<string>();
}
