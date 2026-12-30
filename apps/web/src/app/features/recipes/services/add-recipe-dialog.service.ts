import { inject, Service } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';

import { type ZenDialogRef, ZenDialogService } from '@ui/dialog';

import { AddRecipeDialog } from '../components/add-recipe-dialog/add-recipe-dialog';

@Service()
export class AddRecipeDialogService {
  readonly #dialog = inject(ZenDialogService);
  readonly #transloco = inject(TranslocoService);

  open(): ZenDialogRef<void> {
    return this.#dialog.open(AddRecipeDialog, {
      header: this.#transloco.translate('ADD_RECIPE_DIALOG.TITLE'),
      closeLabel: this.#transloco.translate('COMMON.CLOSE'),
      size: 'md',
    });
  }
}
