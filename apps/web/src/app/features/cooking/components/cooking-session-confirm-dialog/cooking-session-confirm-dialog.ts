import { Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ZenButton } from '@ui/button';
import { ZEN_DIALOG_DATA, ZEN_DIALOG_REF, ZenDialogRef } from '@ui/dialog';

export interface CookingSessionConfirmData {
  readonly body: string;
  readonly confirmLabel: string;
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
      return { body: raw.body, confirmLabel };
    }
    return { body: '', confirmLabel: '' };
  }
}
