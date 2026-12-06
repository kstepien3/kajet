import { Component, computed, input, output, signal } from '@angular/core';
import { type FieldTree, FormField } from '@angular/forms/signals';
import { TranslocoPipe } from '@jsverse/transloco';
import { ZenAlert } from '@ui/alert';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { ClipboardPasteIcon, PlusIcon, Trash2Icon } from '@ui/icon/icons';
import { ZenInput } from '@ui/input';
import { ZenSelect } from '@ui/select';
import { ZenSwitch } from '@ui/switch';
import { ZenTextarea } from '@ui/textarea';

import type { RecipeIngredientFormRow } from '../../models/recipe-editor.form';
import {
  AISLE_LABEL_KEYS,
  INGREDIENT_UNITS,
  SUPERMARKET_AISLES,
  UNIT_LABEL_KEYS,
} from '../../models/recipe-editor.meta';
import { parseIngredientLines } from '../../models/recipe-editor.paste';

@Component({
  selector: 'app-editor-ingredients-section',
  imports: [TranslocoPipe, FormField, ZenAlert, ZenButton, ZenIcon, ZenInput, ZenSelect, ZenSwitch, ZenTextarea],
  templateUrl: './editor-ingredients-section.html',
  styleUrl: './editor-ingredients-section.scss',
})
export class EditorIngredientsSection {
  readonly ingredientsField = input.required<FieldTree<readonly RecipeIngredientFormRow[]>>();

  readonly addRow = output<void>();
  readonly removeRow = output<string>();
  readonly appendParsedRows = output<readonly RecipeIngredientFormRow[]>();

  readonly showPasteHelper = signal(false);
  readonly pasteDraft = signal('');

  protected readonly rows = computed(() => this.ingredientsField()().value());

  protected readonly collectionErrors = computed(() => {
    const state = this.ingredientsField()();
    return state.invalid() && (state.touched() || state.dirty()) ? state.errors() : [];
  });

  protected readonly ingredientUnits = INGREDIENT_UNITS;
  protected readonly supermarketAisles = SUPERMARKET_AISLES;
  protected readonly aisleLabelKeys = AISLE_LABEL_KEYS;
  protected readonly unitLabelKeys = UNIT_LABEL_KEYS;
  protected readonly pasteIcon = ClipboardPasteIcon;
  protected readonly plusIcon = PlusIcon;
  protected readonly trashIcon = Trash2Icon;

  protected rowErrors(field: FieldTree<RecipeIngredientFormRow, number>): readonly { readonly message?: string }[] {
    const state = field();
    return state.invalid() && (state.touched() || state.dirty()) ? state.errors() : [];
  }

  protected togglePasteHelper(): void {
    this.showPasteHelper.update(open => !open);
  }

  protected applyPaste(): void {
    const parsed = parseIngredientLines(this.pasteDraft());
    if (parsed.length === 0) return;
    this.appendParsedRows.emit(parsed);
    this.pasteDraft.set('');
    this.showPasteHelper.set(false);
  }
}
