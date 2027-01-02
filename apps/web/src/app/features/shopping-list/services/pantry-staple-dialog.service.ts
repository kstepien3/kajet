import { inject, Service } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';

import type { PantryStaple } from '@kajet/shared-contracts';
import { type ZenDialogRef, ZenDialogService } from '@ui/dialog';

import { PantryStapleDeleteDialog } from '../components/pantry-staple-delete-dialog/pantry-staple-delete-dialog';
import { PantryStapleFormDialog } from '../components/pantry-staple-form-dialog/pantry-staple-form-dialog';

/** Opens the Pantry Staple add/edit form and its delete confirmation dialog. */
@Service()
export class PantryStapleDialogService {
  readonly #dialog = inject(ZenDialogService);
  readonly #transloco = inject(TranslocoService);

  /** Opens the staple form; `null` adds a new staple, a staple edits it. */
  openForm(staple: PantryStaple | null): ZenDialogRef<void> {
    // The add/edit titles are picked at runtime, so `marker()` makes both keys extractable.
    const titleKey = staple ? marker('SHOPPING_LIST.PANTRY.EDIT_TITLE') : marker('SHOPPING_LIST.PANTRY.ADD_TITLE');
    return this.#dialog.open(PantryStapleFormDialog, {
      header: this.#transloco.translate(titleKey),
      closeLabel: this.#transloco.translate('COMMON.CLOSE'),
      size: 'md',
      inputs: { staple },
    });
  }

  /** Confirms deleting a staple by name; resolves `true` only when the user accepts. */
  confirmDelete(staple: PantryStaple): Promise<boolean | undefined> {
    const ref = this.#dialog.open<PantryStapleDeleteDialog, boolean>(PantryStapleDeleteDialog, {
      header: this.#transloco.translate('SHOPPING_LIST.PANTRY.DELETE_STAPLE'),
      closeLabel: this.#transloco.translate('COMMON.CLOSE'),
      size: 'sm',
      inputs: { name: staple.name },
    });
    return ref.closed;
  }
}
