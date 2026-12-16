import { Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ZenButton } from '@ui/button';
import { ZEN_DIALOG_DATA, ZEN_DIALOG_REF, ZenDialogRef } from '@ui/dialog';

export interface CookingSessionConfirmData {
  readonly body: string;
  readonly confirmLabel: string;
}

@Component({
  selector: 'app-cooking-session-confirm-dialog',
  imports: [TranslocoPipe, ZenButton],
  template: `
    <div class="confirm-dialog-content">
      <p class="confirm-dialog-message">{{ data.body }}</p>
      <div class="confirm-dialog-actions">
        <button
          data-testid="cooking-session-confirm-cancel-button"
          type="button"
          variant="outline"
          zen-button
          (click)="cancel()"
        >
          {{ 'COMMON.CANCEL' | transloco }}
        </button>
        @if (data.confirmLabel) {
          <button
            color="danger"
            data-testid="cooking-session-confirm-accept-button"
            type="button"
            variant="solid"
            zen-button
            (click)="confirm()"
          >
            {{ data.confirmLabel }}
          </button>
        }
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
export class CookingSessionConfirmDialog {
  readonly data: CookingSessionConfirmData = this.#readDialogData();

  readonly #dialogRef = inject<ZenDialogRef<boolean>>(ZEN_DIALOG_REF);

  cancel(): void {
    this.#dialogRef.close(false);
  }

  confirm(): void {
    this.#dialogRef.close(true);
  }

  #readDialogData(): CookingSessionConfirmData {
    const raw = inject(ZEN_DIALOG_DATA);
    if (raw && typeof raw === 'object' && 'body' in raw && typeof raw.body === 'string') {
      const confirmLabel = 'confirmLabel' in raw && typeof raw.confirmLabel === 'string' ? raw.confirmLabel : '';
      return { body: raw.body, confirmLabel };
    }
    return { body: '', confirmLabel: '' };
  }
}
