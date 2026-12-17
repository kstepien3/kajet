import { Component, inject, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ZenButton } from '@ui/button';
import { ZEN_DIALOG_REF, ZenDialogRef } from '@ui/dialog';
import { ZenIcon } from '@ui/icon';
import { CheckIcon, PencilIcon } from '@ui/icon/icons';
import { ZenTextarea } from '@ui/textarea';
import { ZenToastService } from '@ui/toast';

import { CookingSessionStore } from '../../store/cooking-session.store';

/**
 * The family-note dialog opened from the Cooking Mode header: read mode presents the stored
 * note (or the empty state), edit mode swaps in the draft editor. Saving goes through the
 * store's `saveFamilyNote`; the dialog stays open when the save fails so the draft survives.
 */
@Component({
  selector: 'app-cooking-notes-dialog',
  imports: [TranslocoPipe, ZenButton, ZenIcon, ZenTextarea],
  templateUrl: './cooking-notes-dialog.html',
  styleUrl: './cooking-notes-dialog.scss',
})
export class CookingNotesDialog {
  protected readonly checkIcon = CheckIcon;
  protected readonly pencilIcon = PencilIcon;
  /** A recipe without a note opens straight into the editor (prototype); one with a note reads first. */
  protected readonly storedNote = inject(CookingSessionStore).recipe()?.note ?? '';
  protected readonly isEditing = signal(this.storedNote.trim() === '');
  protected readonly draft = signal(this.storedNote);

  // Field initializers run in declaration order and member-ordering keeps protected fields
  // first, so `storedNote` cannot read `#store` (declared below) — the second inject call
  // resolves to the same singleton.
  readonly #store = inject(CookingSessionStore);
  readonly #dialogRef = inject<ZenDialogRef<boolean>>(ZEN_DIALOG_REF);
  readonly #toast = inject(ZenToastService);
  readonly #transloco = inject(TranslocoService);

  protected startEditing(): void {
    this.draft.set(this.storedNote);
    this.isEditing.set(true);
  }

  protected cancelEditing(): void {
    this.draft.set(this.storedNote);
    this.isEditing.set(false);
  }

  protected save(): void {
    this.#store.saveFamilyNote(this.draft()).subscribe(saved => {
      if (!saved) {
        this.#toast.error(this.#transloco.translate('COOKING.NOTES_SAVE_FAILED'));
        return;
      }
      this.#toast.success(this.#transloco.translate('COOKING.NOTES_SAVED'));
      this.#dialogRef.close(true);
    });
  }

  protected close(): void {
    this.#dialogRef.close(false);
  }
}
