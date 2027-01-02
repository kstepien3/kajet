import { inject, Service } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';

import { type ZenDialogRef, ZenDialogService } from '@ui/dialog';

import { ShareShoppingListDialog } from '../components/share-shopping-list-dialog/share-shopping-list-dialog';

export interface ShoppingListShareDialogTexts {
  readonly textWithoutChecked: string;
  readonly textWithChecked: string;
}

@Service()
export class ShareShoppingListDialogService {
  readonly #dialog = inject(ZenDialogService);
  readonly #transloco = inject(TranslocoService);

  open(texts: ShoppingListShareDialogTexts): ZenDialogRef<void> {
    return this.#dialog.open(ShareShoppingListDialog, {
      header: this.#transloco.translate('SHOPPING_LIST.SHARE_DIALOG.TITLE'),
      closeLabel: this.#transloco.translate('COMMON.CLOSE'),
      size: 'md',
      inputs: { ...texts },
    });
  }
}
