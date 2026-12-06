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
  template: `
    <div class="confirm-dialog-content">
      <p class="confirm-dialog-message">
        {{ 'RECIPES.DELETE_CONFIRM_BODY' | transloco: { title: data.title } }}
      </p>
      <div class="confirm-dialog-actions">
        <button data-testid="delete-recipe-cancel-button" type="button" variant="outline" zen-button (click)="cancel()">
          {{ 'COMMON.CANCEL' | transloco }}
        </button>
        <button
          color="danger"
          data-testid="delete-recipe-confirm-button"
          type="button"
          variant="solid"
          zen-button
          (click)="confirm()"
        >
          {{ 'RECIPES.DELETE_RECIPE' | transloco }}
        </button>
      </div>
    </div>
  `,
  styles: [
    `
      .confirm-dialog-content {
        display: flex;
        flex-direction: column;
        gap: var(--space-5);
      }

      .confirm-dialog-message {
        margin: 0;
        color: var(--foreground);
        font-size: var(--text-sm);
        line-height: 1.5;
      }

      .confirm-dialog-actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: var(--space-3);
      }
    `,
  ],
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
