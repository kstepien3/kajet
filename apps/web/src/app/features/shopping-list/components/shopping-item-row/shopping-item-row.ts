import { Component, computed, inject, input, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { UNIT_LABEL_KEYS } from '@/features/recipes';
import { formatShoppingQuantity, type ShoppingQuantityLabels } from '@kajet/nutrition-engine';
import type { ShoppingListItem } from '@kajet/shared-contracts';
import { injectActiveLocale } from '@shared/components';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { ChevronDownIcon, ChevronUpIcon, PencilIcon, Trash2Icon } from '@ui/icon/icons';

import type { ManualItemFormModel } from '../../models/manual-item.form';
import { formatShortDate } from '../../models/shopping-list-format';
import { ShoppingListStore } from '../../store/shopping-list.store';
import { ManualItemForm } from '../manual-item-form/manual-item-form';

/**
 * One Shopping List row: 40px checkbox, bold name, formatted quantity pill, an optional
 * expandable merged-sources panel, and inline edit/delete for manual rows. Checked rows
 * dim with a line-through label and stay visible (sorted to the bottom by the aisle card).
 */
@Component({
  selector: 'app-shopping-item-row',
  imports: [TranslocoPipe, ManualItemForm, ZenButton, ZenIcon],
  templateUrl: './shopping-item-row.html',
  styleUrl: './shopping-item-row.scss',
})
export class ShoppingItemRow {
  readonly item = input.required<ShoppingListItem>();

  protected readonly expanded = signal(false);
  protected readonly editing = signal(false);

  protected readonly chevronDownIcon = ChevronDownIcon;
  protected readonly chevronUpIcon = ChevronUpIcon;
  protected readonly pencilIcon = PencilIcon;
  protected readonly trashIcon = Trash2Icon;

  protected readonly store = inject(ShoppingListStore);
  protected readonly locale = injectActiveLocale();
  protected readonly unitLabels = computed<ShoppingQuantityLabels>(() => {
    const labels: Record<string, string> = {};
    for (const [unit, key] of Object.entries(UNIT_LABEL_KEYS)) {
      labels[unit] = this.#transloco.translate(key);
    }
    return labels;
  });

  protected readonly formattedQuantity = computed(() =>
    formatShoppingQuantity(this.item().quantity, this.item().unit, this.unitLabels())
  );

  /** Pre-formatted merged-source rows for the expanded panel (no template method calls). */
  protected readonly sourceRows = computed(() =>
    this.item().sources.map(source => ({
      label: source.label,
      quantity: formatShoppingQuantity(source.quantity, source.unit, this.unitLabels()),
      planDate: source.planDate ? formatShortDate(source.planDate, this.locale()) : '',
      shoppingListItemId: source.shoppingListItemId ?? null,
    }))
  );

  readonly #transloco = inject(TranslocoService);

  protected onCheckChange(): void {
    const item = this.item();
    this.store.setChecked(item, !item.checked);
  }

  protected toggleExpanded(): void {
    this.expanded.update(value => !value);
  }

  protected startEdit(): void {
    this.editing.set(true);
  }

  protected onSaveEdit(model: ManualItemFormModel): void {
    const item = this.item();
    this.store.updateManualItem({
      id: item.id,
      name: model.name,
      quantity: model.quantity,
      unit: model.unit,
      aisle: model.aisle,
      onSuccess: () => {
        this.editing.set(false);
        this.store.refreshSilently();
      },
    });
  }

  protected onCancelEdit(): void {
    this.editing.set(false);
  }

  protected onDeleteItem(): void {
    const item = this.item();
    this.store.deleteManualItem({ id: item.id, onSuccess: () => this.store.refreshSilently() });
  }

  protected onDeleteSource(shoppingListItemId: string): void {
    this.store.deleteManualItem({ id: shoppingListItemId, onSuccess: () => this.store.refreshSilently() });
  }
}
