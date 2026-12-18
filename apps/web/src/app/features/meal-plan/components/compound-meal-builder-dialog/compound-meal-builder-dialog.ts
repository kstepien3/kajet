import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { type FieldTree, form, FormField, FormRoot, submit } from '@angular/forms/signals';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { type ProductResponse, type RecipeResponse } from '@kajet/shared-contracts';
import { applyZodSchema, errorsWhenDirtyOrTouched } from '@shared/forms';
import { ZenAlert } from '@ui/alert';
import { ZenButton } from '@ui/button';
import { ZEN_DIALOG_REF, type ZenDialogRef } from '@ui/dialog';
import { ZenIcon } from '@ui/icon';
import { PlusIcon, Trash2Icon } from '@ui/icon/icons';
import { ZenInput } from '@ui/input';
import { ZenSegmented, ZenSegmentedItem } from '@ui/segmented';
import { ZenSelect } from '@ui/select';

import { AISLE_LABEL_KEYS, RecipesApiService, SUPERMARKET_AISLES } from '@/features/recipes';

import {
  applyProductToRow,
  applyRecipeToRow,
  createCompoundMealBuilderSchema,
  createEmptyBuilderModel,
  createEmptyComponentRow,
  deriveCompoundCustomLabel,
  entryToBuilderModel,
  toCompoundComponents,
  withComponentSource,
} from '../../models/compound-meal.form';
import type {
  CompoundComponentFormRow,
  CompoundComponentSource,
  CompoundMealBuilderData,
  CompoundMealBuilderFormModel,
} from '../../models/compound-meal.types';
import { ProductsApiService } from '../../services/products-api.service';
import { MealPlanStore } from '../../store/meal-plan.store';

/**
 * Compound Meal builder (Slice 4B): creates a compound entry from Recipe/Product/
 * ad-hoc component rows, or edits an existing compound entry. Validation runs the
 * shared-contracts `CompoundMealComponentSchema` per row through Signal Forms
 * (`applyZodSchema` over a `z.preprocess` form-model schema); the card's gram
 * steppers handle post-creation adjustments.
 */
@Component({
  selector: 'app-compound-meal-builder-dialog',
  imports: [
    TranslocoPipe,
    FormRoot,
    FormField,
    ZenAlert,
    ZenButton,
    ZenIcon,
    ZenInput,
    ZenSegmented,
    ZenSegmentedItem,
    ZenSelect,
  ],
  templateUrl: './compound-meal-builder-dialog.html',
  styleUrl: './compound-meal-builder-dialog.scss',
})
export class CompoundMealBuilderDialog {
  /** A create target or the entry being edited; passed via `options.inputs` by the dialog service. */
  readonly config = input.required<CompoundMealBuilderData>();

  protected readonly model = signal<CompoundMealBuilderFormModel>(createEmptyBuilderModel());

  protected readonly builderForm = form(this.model, schemaPath => {
    applyZodSchema(schemaPath, createCompoundMealBuilderSchema());
  });

  protected readonly componentsField: FieldTree<readonly CompoundComponentFormRow[]> = this.builderForm.components;
  protected readonly customLabelField = this.builderForm.customLabel;

  protected readonly rows = computed(() => this.componentsField().value());
  protected readonly rowErrorsByIndex = computed(() => {
    const rowsField = this.componentsField;
    return rowsField()
      .value()
      .map((_, idx) => errorsWhenDirtyOrTouched(rowsField[idx]()));
  });
  /** Row ids whose picked source yielded no derivable macros — they get the manual-entry hint. */
  protected readonly macrosHintByRowId = computed<Record<string, boolean>>(() => {
    const hints: Record<string, boolean> = {};
    for (const row of this.rows()) {
      if (this.#lacksMacros(row)) hints[row.id] = true;
    }
    return hints;
  });

  protected readonly recipes = signal<readonly RecipeResponse[]>([]);
  protected readonly products = signal<readonly ProductResponse[]>([]);

  protected readonly labelPlaceholder = computed(() => {
    void this.#transloco.activeLang();
    return deriveCompoundCustomLabel(
      this.model().components,
      this.#transloco.translate('MEAL_PLAN.COMPOUND_DEFAULT_LABEL')
    );
  });
  protected readonly macrosHint = computed(() => {
    void this.#transloco.activeLang();
    return this.#transloco.translate('MEAL_PLAN.COMPOUND_MACROS_HINT');
  });

  protected readonly supermarketAisles = SUPERMARKET_AISLES;
  protected readonly aisleLabelKeys = AISLE_LABEL_KEYS;
  protected readonly plusIcon = PlusIcon;
  protected readonly trashIcon = Trash2Icon;

  readonly #dialogRef = inject<ZenDialogRef<void>>(ZEN_DIALOG_REF);
  readonly #recipesApi = inject(RecipesApiService);
  readonly #productsApi = inject(ProductsApiService);
  readonly #mealPlanStore = inject(MealPlanStore);
  readonly #transloco = inject(TranslocoService);

  /** Rows already prefilled from their picked Recipe/Product — one prefill per pick. */
  readonly #appliedPrefill = new Map<string, string>();

  constructor() {
    this.#recipesApi
      .list({})
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: recipes => this.recipes.set(recipes),
        error: () => undefined,
      });
    this.#productsApi
      .list()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: products => this.products.set(products),
        error: () => undefined,
      });

    effect(() => this.#applyRowPrefill());
    effect(() => this.#seedEditModel());
  }

  protected setSource(idx: number, source: CompoundComponentSource): void {
    const rowId = this.model().components[idx]?.id;
    if (rowId) this.#appliedPrefill.delete(rowId);
    this.model.update(current => ({
      ...current,
      components: current.components.map((row, index) => (index === idx ? withComponentSource(row, source) : row)),
    }));
  }

  protected addComponent(): void {
    this.model.update(current => ({ ...current, components: [...current.components, createEmptyComponentRow()] }));
  }

  protected removeComponent(idx: number): void {
    this.model.update(current => {
      if (current.components.length < 2) return current;
      const removed = current.components[idx];
      if (removed) this.#appliedPrefill.delete(removed.id);
      return { ...current, components: current.components.filter((_, index) => index !== idx) };
    });
  }

  protected onSubmit(): void {
    void submit(this.builderForm, () => {
      this.#persist();
      return Promise.resolve(undefined);
    });
  }

  protected close(): void {
    this.#dialogRef.close();
  }

  /**
   * Prefill label/macros/aisle when a Recipe/Product pick lands; user edits after
   * the pick never re-trigger it because the guard keys on the picked source id.
   */
  #applyRowPrefill(): void {
    const rows = this.model().components;
    let changed = false;
    const next = rows.map(row => {
      if (!row.sourceId || this.#appliedPrefill.get(row.id) === row.sourceId) return row;
      if (row.source === 'recipe') {
        const recipe = this.recipes().find(item => item.id === row.sourceId);
        if (!recipe) return row;
        this.#appliedPrefill.set(row.id, row.sourceId);
        changed = true;
        return applyRecipeToRow(row, recipe);
      }
      if (row.source === 'product') {
        const product = this.products().find(item => item.id === row.sourceId);
        if (!product) return row;
        this.#appliedPrefill.set(row.id, row.sourceId);
        changed = true;
        return applyProductToRow(row, product);
      }
      return row;
    });
    if (changed) this.model.update(current => ({ ...current, components: next }));
  }

  /**
   * Inputs land via `options.inputs` after the constructor, so the edit seed runs
   * here instead of a lifecycle hook (banned by lint): the effect's first run
   * happens once the `config` input has been set. It must only track `config` —
   * reading the model back would re-run it on every user edit and re-seed over
   * their changes.
   */
  #seedEditModel(): void {
    const config = this.config();
    if (config.mode !== 'edit') return;
    // Only compound entries are editable here; anything else closes the dialog.
    if (config.entry.entryKind !== 'compound') {
      queueMicrotask(() => this.#dialogRef.close());
      return;
    }
    const seeded = entryToBuilderModel(config.entry);
    this.model.set(seeded);
    // Seed the prefill guard so Edit meal keeps the stored label/macros snapshot
    // instead of re-deriving from the (possibly renamed) linked entities.
    for (const row of seeded.components) {
      if (row.sourceId) this.#appliedPrefill.set(row.id, row.sourceId);
    }
  }

  #persist(): void {
    const current = this.model();
    const components = toCompoundComponents(current);
    const trimmedLabel = current.customLabel.trim();
    const customLabel =
      trimmedLabel.length > 0
        ? trimmedLabel
        : deriveCompoundCustomLabel(components, this.#transloco.translate('MEAL_PLAN.COMPOUND_DEFAULT_LABEL'));

    const config = this.config();
    if (config.mode === 'edit') {
      this.#mealPlanStore.updateCompoundMeal({
        id: config.entry.id,
        components,
        customLabel,
        onSuccess: () => this.#dialogRef.close(),
      });
      return;
    }

    this.#mealPlanStore.addCompoundMeal({
      planDate: config.planDate,
      slot: config.slot,
      components,
      customLabel,
      onSuccess: () => this.#dialogRef.close(),
    });
  }

  #lacksMacros(row: CompoundComponentFormRow): boolean {
    return (
      row.sourceId.length > 0 &&
      row.macrosKcal === null &&
      row.macrosProteinG === null &&
      row.macrosCarbsG === null &&
      row.macrosFatG === null
    );
  }
}
