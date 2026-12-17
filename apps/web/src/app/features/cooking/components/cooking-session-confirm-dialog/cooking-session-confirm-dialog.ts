import { Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ZenButton } from '@ui/button';
import { ZEN_DIALOG_DATA, ZEN_DIALOG_REF, ZenDialogRef } from '@ui/dialog';

/** The confirm button's color: destructive session dialogs keep `danger`; soft ones use `primary`. */
export type SessionConfirmColor = 'primary' | 'danger';

export interface CookingSessionConfirmData {
  readonly body: string;
  readonly confirmLabel: string;
  /** The cancel button's label; `COMMON.CANCEL` when omitted. */
  readonly cancelLabel?: string;
  /** The confirm button's color; `danger` when omitted. */
  readonly confirmColor?: SessionConfirmColor;
}

@Component({
  selector: 'app-cooking-session-confirm-dialog',
  imports: [TranslocoPipe, ZenButton],
  templateUrl: './cooking-session-confirm-dialog.html',
  styleUrl: './cooking-session-confirm-dialog.scss',
})
export class CookingSessionConfirmDialog {
  readonly data: CookingSessionConfirmData = this.#readDialogData();

  readonly #dialogRef = inject<ZenDialogRef<boolean>>(ZEN_DIALOG_REF);

  cancel(): void {
    this.#dialogRef.close(false);
  }

  confirm(): void {
    this.#dialogRef.close(true);
  }

  #readDialogData(): CookingSessionConfirmData {
    const raw = inject(ZEN_DIALOG_DATA);
    if (raw && typeof raw === 'object' && 'body' in raw && typeof raw.body === 'string') {
      const confirmLabel = 'confirmLabel' in raw && typeof raw.confirmLabel === 'string' ? raw.confirmLabel : '';
      const cancelLabel = 'cancelLabel' in raw && typeof raw.cancelLabel === 'string' ? raw.cancelLabel : undefined;
      const confirmColor =
        'confirmColor' in raw && (raw.confirmColor === 'primary' || raw.confirmColor === 'danger')
          ? raw.confirmColor
          : undefined;
      return { body: raw.body, confirmLabel, cancelLabel, confirmColor };
    }
    return { body: '', confirmLabel: '' };
  }
}
