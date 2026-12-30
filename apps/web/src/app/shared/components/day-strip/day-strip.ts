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
  /** `multi` turns each cell into a toggle; the parent owns the toggle semantics. */
  readonly mode = input<'single' | 'multi'>('single');

  readonly daySelected = output<string>();
  readonly dayToggled = output<string>();

  protected onDayTap(day: DayStripDay): void {
    if (this.mode() === 'multi') {
      this.dayToggled.emit(day.date);
      return;
    }
    this.daySelected.emit(day.date);
  }
}
