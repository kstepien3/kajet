import { Component, computed, inject, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { AISLE_LABEL_KEYS } from '@/features/recipes';
import { formatShoppingQuantity } from '@kajet/nutrition-engine';
import type { PantryStaple } from '@kajet/shared-contracts';
import { injectActiveLocale } from '@shared/components';
import { ZenBadge } from '@ui/badge';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { ChevronDownIcon, PackageIcon, PencilIcon, PlusIcon, Trash2Icon } from '@ui/icon/icons';

import { formatLastBoughtDate } from '../../models/shopping-list-format';
import { injectUnitLabels } from '../../models/unit-labels';
import { PantryStapleDialogService } from '../../services/pantry-staple-dialog.service';
import { ShoppingListStore } from '../../store/shopping-list.store';

/** Display-ready view model for one Pantry Staple row (pre-formatted, no template method calls). */
interface PantryStapleRow {
  staple: PantryStaple;
  aisleLabelKey: string;
  quantityLabel: string;
  lastBoughtLabel: string;
  onListLabel: string | null;
}

/**
 * Collapsed-by-default Pantry Staples accordion below the aisle cards: a disclosure header
 * over each staple's name, aisle badge, default re-add quantity, last-bought date, low/on-list
 * state, and the `+ Add to list`, Edit, and Delete actions.
 */
@Component({
  selector: 'app-pantry-staples-accordion',
  imports: [TranslocoPipe, ZenBadge, ZenButton, ZenIcon],
  templateUrl: './pantry-staples-accordion.html',
  styleUrl: './pantry-staples-accordion.scss',
})
export class PantryStaplesAccordion {
  /** Collapsed by default per GLOSSARY.md; the user opts in to manage staples. */
  protected readonly expanded = signal(false);

  protected readonly packageIcon = PackageIcon;
  protected readonly chevronIcon = ChevronDownIcon;
  protected readonly plusIcon = PlusIcon;
  protected readonly pencilIcon = PencilIcon;
  protected readonly trashIcon = Trash2Icon;

  protected readonly store = inject(ShoppingListStore);
  protected readonly dialogs = inject(PantryStapleDialogService);
  protected readonly locale = injectActiveLocale();

  protected readonly unitLabels = injectUnitLabels();

  protected readonly rows = computed<readonly PantryStapleRow[]>(() =>
    this.store.pantryStaples().map(staple => this.#toRow(staple))
  );

  protected readonly stapleCount = computed(() => this.store.pantryStaples().length);

  readonly #transloco = inject(TranslocoService);

  protected toggle(): void {
    this.expanded.update(value => !value);
  }

  protected openAddForm(): void {
    this.dialogs.openForm(null);
  }

  protected openEditForm(staple: PantryStaple): void {
    this.dialogs.openForm(staple);
  }

  protected addToList(staple: PantryStaple): void {
    this.store.addStapleToList({ id: staple.id, anchorDate: this.store.anchorDate() });
  }

  protected async onDelete(staple: PantryStaple): Promise<void> {
    const confirmed = await this.dialogs.confirmDelete(staple);
    if (confirmed) this.store.deleteStaple({ id: staple.id });
  }

  #toRow(staple: PantryStaple): PantryStapleRow {
    return {
      staple,
      aisleLabelKey: AISLE_LABEL_KEYS[staple.aisle],
      quantityLabel: formatShoppingQuantity(staple.defaultQuantity, staple.defaultUnit, this.unitLabels()),
      lastBoughtLabel: this.#lastBoughtLabel(staple),
      onListLabel: this.#onListLabel(staple),
    };
  }

  #lastBoughtLabel(staple: PantryStaple): string {
    if (!staple.lastBoughtAt) return this.#transloco.translate('SHOPPING_LIST.PANTRY.NEVER_BOUGHT');
    const date = formatLastBoughtDate(staple.lastBoughtAt, this.locale());
    return this.#transloco.translate('SHOPPING_LIST.PANTRY.LAST_BOUGHT', { date });
  }

  /** The "On list" badge text: the current quantity when known, else the bare label, else hidden. */
  #onListLabel(staple: PantryStaple): string | null {
    if (!staple.isOnList) return null;
    if (staple.onListQuantity === null) return this.#transloco.translate('SHOPPING_LIST.PANTRY.ON_LIST');
    const quantity = formatShoppingQuantity(
      staple.onListQuantity,
      staple.onListUnit ?? staple.defaultUnit,
      this.unitLabels()
    );
    return this.#transloco.translate('SHOPPING_LIST.PANTRY.ON_LIST_QUANTITY', { quantity });
  }
}
