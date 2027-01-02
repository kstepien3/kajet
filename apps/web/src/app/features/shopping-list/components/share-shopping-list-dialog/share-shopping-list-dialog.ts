import { Component, computed, inject, input, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { AISLE_LABEL_KEYS, SUPERMARKET_AISLES } from '@/features/recipes';
import type { ShoppingListItem } from '@kajet/shared-contracts';
import { injectActiveLocale } from '@shared/components';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { CopyIcon, ShareIcon } from '@ui/icon/icons';
import { ZenSwitch } from '@ui/switch';
import { ZenToastService } from '@ui/toast';

import { buildShareShoppingListText } from '../../models/shopping-list-share';
import { injectUnitLabels } from '../../models/unit-labels';

/**
 * Share / export dialog for the Shopping List: a live plain-text preview grouped by aisle, an
 * "Include checked items" switch, Copy-to-clipboard, and the Web Share API (shown only when the
 * browser supports `navigator.share`). Anonymous public share links stay out of scope.
 */
@Component({
  selector: 'app-share-shopping-list-dialog',
  imports: [TranslocoPipe, ZenButton, ZenIcon, ZenSwitch],
  templateUrl: './share-shopping-list-dialog.html',
  styleUrl: './share-shopping-list-dialog.scss',
})
export class ShareShoppingListDialog {
  /** The current Shopping List rows to export. */
  readonly items = input.required<readonly ShoppingListItem[]>();

  protected readonly includeChecked = signal(false);

  protected readonly copyIcon = CopyIcon;
  protected readonly shareIcon = ShareIcon;

  /** Web Share API availability; the Share action stays hidden when unsupported. */
  protected readonly canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  protected readonly textTitle = computed(() => {
    this.locale();
    return this.#transloco.translate('SHOPPING_LIST.SHARE.TEXT_TITLE');
  });

  protected readonly unitLabels = injectUnitLabels();

  protected readonly aisleLabels = computed<Record<string, string>>(() => {
    this.locale();
    const labels: Record<string, string> = {};
    for (const aisle of SUPERMARKET_AISLES) {
      labels[aisle] = this.#transloco.translate(AISLE_LABEL_KEYS[aisle]);
    }
    return labels;
  });

  /** Live preview text; recomputes when items or the include-checked toggle change. */
  protected readonly previewText = computed(() =>
    buildShareShoppingListText(this.items(), {
      title: this.textTitle(),
      aisleLabels: this.aisleLabels(),
      unitLabels: this.unitLabels(),
      aisles: SUPERMARKET_AISLES,
      includeChecked: this.includeChecked(),
    })
  );

  protected readonly hasContent = computed(
    () => (this.includeChecked() ? this.items() : this.items().filter(item => !item.checked)).length > 0
  );

  protected readonly locale = injectActiveLocale();

  readonly #toast = inject(ZenToastService);
  readonly #transloco = inject(TranslocoService);

  protected onIncludeCheckedChange(checked: boolean): void {
    this.includeChecked.set(checked);
  }

  protected copyText(): void {
    if (!navigator.clipboard?.writeText) {
      this.#toast.error(this.#transloco.translate('SHOPPING_LIST.SHARE.COPY_FAILED'));
      return;
    }
    navigator.clipboard.writeText(this.previewText()).then(
      () => this.#toast.success(this.#transloco.translate('SHOPPING_LIST.SHARE.COPIED')),
      () => this.#toast.error(this.#transloco.translate('SHOPPING_LIST.SHARE.COPY_FAILED'))
    );
  }

  protected send(): void {
    navigator.share({ title: this.textTitle(), text: this.previewText() }).catch((error: unknown) => {
      // A cancelled share sheet rejects with AbortError; that is a silent no-op, not a failure.
      if (error instanceof Error && error.name === 'AbortError') return;
      this.#toast.error(this.#transloco.translate('SHOPPING_LIST.SHARE.SEND_FAILED'));
    });
  }
}
