import { Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import type { RepeatDayMode } from '@kajet/shared-contracts';
import { ZenButton } from '@ui/button';
import { ZEN_DIALOG_REF, type ZenDialogRef } from '@ui/dialog';

/**
 * Asks how a past day's meals should land on today when today already has plans:
 * Replace today (the API deletes today's entries, then copies) or Add to today (append).
 */
@Component({
  selector: 'app-repeat-day-dialog',
  imports: [TranslocoPipe, ZenButton],
  templateUrl: './repeat-day-dialog.html',
  styleUrl: './repeat-day-dialog.scss',
})
export class RepeatDayDialog {
  readonly #dialogRef = inject<ZenDialogRef<RepeatDayMode | null>>(ZEN_DIALOG_REF);

  choose(mode: RepeatDayMode): void {
    this.#dialogRef.close(mode);
  }

  cancel(): void {
    this.#dialogRef.close(null);
  }
}
