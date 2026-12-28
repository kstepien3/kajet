import { inject, Pipe, type PipeTransform } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';

@Pipe({ name: 'shortDuration', pure: false })
export class ShortDurationPipe implements PipeTransform {
  readonly #transloco = inject(TranslocoService);

  transform(totalMinutes: number | null | undefined): string {
    if (totalMinutes === null || totalMinutes === undefined) return '';
    if (totalMinutes < 60) {
      return this.#transloco.translate(marker('RECIPES.TOTAL_TIME_SHORT'), { min: totalMinutes });
    }
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return minutes === 0
      ? this.#transloco.translate(marker('COOKING.TIMER_HOURS_SHORT'), { hours })
      : this.#transloco.translate(marker('COOKING.TIMER_HOURS_MINUTES_SHORT'), { hours, minutes });
  }
}
