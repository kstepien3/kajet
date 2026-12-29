import { Component, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { ZenButton } from '@ui/button';
import { ZEN_DIALOG_REF, ZenDialogRef } from '@ui/dialog';

@Component({
  selector: 'app-delete-recipe-confirm-dialog',
  imports: [TranslocoPipe, ZenButton],
  templateUrl: './delete-recipe-confirm-dialog.html',
  styleUrl: './delete-recipe-confirm-dialog.scss',
})
export class DeleteRecipeConfirmDialog {
  readonly title = input.required<string>();

  readonly #dialogRef = inject<ZenDialogRef<boolean>>(ZEN_DIALOG_REF);

  cancel(): void {
    this.#dialogRef.close(false);
  }

  confirm(): void {
    this.#dialogRef.close(true);
  }
}
