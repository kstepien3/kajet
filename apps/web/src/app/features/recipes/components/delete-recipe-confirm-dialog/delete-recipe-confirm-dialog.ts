import { Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ZenButton } from '@ui/button';
import { ZEN_DIALOG_DATA, ZEN_DIALOG_REF, ZenDialogRef } from '@ui/dialog';

export interface DeleteRecipeConfirmData {
  readonly title: string;
}

@Component({
  selector: 'app-delete-recipe-confirm-dialog',
  imports: [TranslocoPipe, ZenButton],
  templateUrl: './delete-recipe-confirm-dialog.html',
  styleUrl: './delete-recipe-confirm-dialog.scss',
})
export class DeleteRecipeConfirmDialog {
  readonly data: DeleteRecipeConfirmData = this.#readDialogData();

  readonly #dialogRef = inject<ZenDialogRef<boolean>>(ZEN_DIALOG_REF);

  cancel(): void {
    this.#dialogRef.close(false);
  }

  confirm(): void {
    this.#dialogRef.close(true);
  }

  #readDialogData(): DeleteRecipeConfirmData {
    const raw = inject(ZEN_DIALOG_DATA);
    if (raw && typeof raw === 'object' && 'title' in raw && typeof raw.title === 'string') {
      return { title: raw.title };
    }
    return { title: '' };
  }
}
