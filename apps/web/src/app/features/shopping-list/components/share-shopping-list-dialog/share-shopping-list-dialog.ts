import { Component, computed, inject, input, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { ZenButton } from '@ui/button';
import { ZEN_DIALOG_REF, ZenDialogRef } from '@ui/dialog';
import { ZenIcon } from '@ui/icon';
import { CopyIcon } from '@ui/icon/icons';
import { ZenSwitch } from '@ui/switch';
import { ZenToastService } from '@ui/toast';

/** Preview dialog for the to-buy list text with an include-checked-items toggle and clipboard copy. */
@Component({
  selector: 'app-share-shopping-list-dialog',
  imports: [TranslocoPipe, ZenButton, ZenIcon, ZenSwitch],
  templateUrl: './share-shopping-list-dialog.html',
  styleUrl: './share-shopping-list-dialog.scss',
})
export class ShareShoppingListDialog {
  readonly textWithoutChecked = input.required<string>();
  readonly textWithChecked = input.required<string>();

  protected readonly copyIcon = CopyIcon;

  protected readonly includeChecked = signal(false);

  protected readonly previewText = computed(() =>
    this.includeChecked() ? this.textWithChecked() : this.textWithoutChecked()
  );

  readonly #dialogRef = inject<ZenDialogRef<void>>(ZEN_DIALOG_REF);
  readonly #transloco = inject(TranslocoService);
  readonly #toast = inject(ZenToastService);

  protected async copyPreview(): Promise<void> {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(this.previewText());
    } catch {
      this.#toast.error(this.#transloco.translate('SHOPPING_LIST.SHARE_DIALOG.COPY_FAILED'));
      return;
    }
    this.#toast.success(this.#transloco.translate('SHOPPING_LIST.SHARE_COPIED'));
    this.#dialogRef.close();
  }
}
