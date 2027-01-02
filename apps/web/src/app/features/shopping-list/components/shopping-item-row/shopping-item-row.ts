import { Component, computed, inject, input, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { formatShoppingQuantity, type ShoppingQuantityLabels } from '@kajet/nutrition-engine';
import type { ShoppingListItem } from '@kajet/shared-contracts';
import { injectActiveLocale } from '@shared/components';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { CheckIcon, ChevronDownIcon, ChevronUpIcon, PencilIcon, Trash2Icon } from '@ui/icon/icons';

import { buildUnitLabels } from '../../models/quantity-labels';
import { formatShortDate } from '../../models/shopping-list-format';
import { ShoppingListStore } from '../../store/shopping-list.store';

/**
 * Renders one Shopping List item with check toggle, formatted quantity, expandable source
 * breakdown, and manual edit or delete actions. Checked items stay visible and dimmed.
 */
@Component({
  selector: 'app-shopping-item-row',
  imports: [TranslocoPipe, ZenButton, ZenIcon],
  templateUrl: './shopping-item-row.html',
  styleUrl: './shopping-item-row.scss',
})
export class ShoppingItemRow {
  readonly item = input.required<ShoppingListItem>();

  protected readonly expanded = signal(false);

  /** The quick bar edits this row's manual item, or one of its merged manual sources. */
  protected readonly isEditing = computed(() => {
    const editingId = this.store.editingManualItemId();
    if (editingId === null) return false;
    return editingId === this.item().id || this.item().sources.some(source => source.shoppingListItemId === editingId);
  });

  protected readonly chevronDownIcon = ChevronDownIcon;
  protected readonly chevronUpIcon = ChevronUpIcon;
  protected readonly checkIcon = CheckIcon;
  protected readonly pencilIcon = PencilIcon;
  protected readonly trashIcon = Trash2Icon;

  protected readonly store = inject(ShoppingListStore);
  protected readonly locale = injectActiveLocale();
  protected readonly unitLabels = computed<ShoppingQuantityLabels>(() => {
    this.locale();
    return buildUnitLabels(this.#transloco);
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

  /** Accessible name for the icon-only toggle: state action plus the merged-source count. */
  protected readonly sourcesToggleLabel = computed(() => {
    this.locale();
    const action = this.expanded()
      ? this.#transloco.translate('SHOPPING_LIST.HIDE_SOURCES')
      : this.#transloco.translate('SHOPPING_LIST.SHOW_SOURCES');
    const count = this.#transloco.translate('SHOPPING_LIST.SOURCE_COUNT', { count: this.item().sources.length });
    return `${action} (${count})`;
  });

  /** Item name plus the check action so screen readers hear what the name button does. */
  protected readonly rowToggleLabel = computed(() => {
    this.locale();
    const action = this.item().checked
      ? this.#transloco.translate('SHOPPING_LIST.MARK_UNCHECKED')
      : this.#transloco.translate('SHOPPING_LIST.MARK_CHECKED');
    return `${this.item().name}, ${action}`;
  });

  readonly #transloco = inject(TranslocoService);

  protected onCheckChange(): void {
    this.toggleChecked();
  }

  /** Tapping the name button toggles the check, matching the whole-row tap of the prototype. */
  protected toggleChecked(): void {
    const item = this.item();
    this.store.setChecked(item, !item.checked);
  }

  protected toggleExpanded(): void {
    this.expanded.update(value => !value);
  }

  protected startEdit(): void {
    this.store.beginEditingManualItem(this.item().id);
  }

  protected onDeleteItem(): void {
    const item = this.item();
    this.store.deleteManualItem({ id: item.id, onSuccess: () => this.store.refreshSilently() });
  }

  protected onDeleteSource(shoppingListItemId: string): void {
    this.store.deleteManualItem({ id: shoppingListItemId, onSuccess: () => this.store.refreshSilently() });
  }

  protected onEditSource(shoppingListItemId: string): void {
    this.store.beginEditingManualItem(shoppingListItemId);
  }
}
