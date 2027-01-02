import { inject, Service } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';

import type { ShoppingListItem } from '@kajet/shared-contracts';
import { ZenDialogService } from '@ui/dialog';

import { ShareShoppingListDialog } from '../components/share-shopping-list-dialog/share-shopping-list-dialog';

/** Opens the Shopping List share/export dialog with the current rows. */
@Service()
export class ShareShoppingListDialogService {
  readonly #dialog = inject(ZenDialogService);
  readonly #transloco = inject(TranslocoService);

  open(items: readonly ShoppingListItem[]): void {
    this.#dialog.open(ShareShoppingListDialog, {
      header: this.#transloco.translate('SHOPPING_LIST.SHARE.DIALOG_TITLE'),
      closeLabel: this.#transloco.translate('COMMON.CLOSE'),
      size: 'md',
      inputs: { items },
    });
  }
}
