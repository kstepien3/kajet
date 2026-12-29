import { Component, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { ZenButton } from '@ui/button';
import { ZEN_DIALOG_REF, ZenDialogRef } from '@ui/dialog';

/** The confirm button's color: destructive session dialogs keep `danger`; soft ones use `primary`. */
export type SessionConfirmColor = 'primary' | 'danger';

@Component({
  selector: 'app-cooking-session-confirm-dialog',
  imports: [TranslocoPipe, ZenButton],
  templateUrl: './cooking-session-confirm-dialog.html',
  styleUrl: './cooking-session-confirm-dialog.scss',
})
export class CookingSessionConfirmDialog {
  readonly body = input.required<string>();
  readonly confirmLabel = input('');
  /** The cancel button's label; `COMMON.CANCEL` when omitted. */
  readonly cancelLabel = input<string | undefined>();
  /** The confirm button's color; `danger` when omitted. */
  readonly confirmColor = input<SessionConfirmColor | undefined>();

  readonly #dialogRef = inject<ZenDialogRef<boolean>>(ZEN_DIALOG_REF);

  cancel(): void {
    this.#dialogRef.close(false);
  }

  confirm(): void {
    this.#dialogRef.close(true);
  }
}
