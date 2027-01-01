import { Component, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { ZenButton } from '@ui/button';
import { ZEN_DIALOG_REF, type ZenDialogRef } from '@ui/dialog';

/** Confirms deleting a Pantry Staple; resolves `true` only when the user accepts. */
@Component({
  selector: 'app-pantry-staple-delete-dialog',
  imports: [TranslocoPipe, ZenButton],
  templateUrl: './pantry-staple-delete-dialog.html',
  styleUrl: './pantry-staple-delete-dialog.scss',
})
export class PantryStapleDeleteDialog {
  /** The staple's name, interpolated into the confirmation body. */
  readonly name = input.required<string>();

  readonly #dialogRef = inject<ZenDialogRef<boolean>>(ZEN_DIALOG_REF);

  cancel(): void {
    this.#dialogRef.close(false);
  }

  confirm(): void {
    this.#dialogRef.close(true);
  }
}
