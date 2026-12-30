import { Component, computed, inject, input, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { UNIT_LABEL_KEYS } from '@/features/recipes';
import { formatShoppingQuantity, type ShoppingQuantityLabels } from '@kajet/nutrition-engine';
import type { ShoppingListItem } from '@kajet/shared-contracts';
import { injectActiveLocale } from '@shared/components';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { CheckIcon, ChevronDownIcon, ChevronUpIcon, PencilIcon, Trash2Icon } from '@ui/icon/icons';

import type { ManualItemFormModel } from '../../models/manual-item.form';
import { formatShortDate } from '../../models/shopping-list-format';
import { ShoppingListStore } from '../../store/shopping-list.store';
import { ManualItemForm } from '../manual-item-form/manual-item-form';

/**
 * One Shopping List row: 40px checkbox with a check glyph, bold name, right-pinned quantity
 * pill, an icon-only expandable merged-sources toggle, and inline edit/delete for manual rows.
 * Tapping the row body (away from its controls) toggles the check. Checked rows dim with a
 * line-through label and stay visible (sorted to the bottom by the aisle card).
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
  protected readonly checkIcon = CheckIcon;
  protected readonly pencilIcon = PencilIcon;
  protected readonly trashIcon = Trash2Icon;

  protected readonly store = inject(ShoppingListStore);
  protected readonly locale = injectActiveLocale();
  protected readonly unitLabels = computed<ShoppingQuantityLabels>(() => {
    this.locale();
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
