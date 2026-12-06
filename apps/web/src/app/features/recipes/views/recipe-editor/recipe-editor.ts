import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { form, FormField, FormRoot, submit } from '@angular/forms/signals';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { type EquipmentType, type MealSlot, MealSlotSchema, type RecipeOriginType } from '@kajet/shared-contracts';
import { EquipmentIcon, RecipePhoto } from '@shared/components';
import { applyZodSchema } from '@shared/forms';
import { ZenAlert } from '@ui/alert';
import { ZenButton } from '@ui/button';
import { type ChipGroupValue, ZenChip, ZenChipGroup } from '@ui/chip';
import { ZenDetails, ZenDetailsHint } from '@ui/details';
import { ZenIcon } from '@ui/icon';
import { ArrowLeftIcon, CheckIcon, ChevronDownIcon, PlusIcon, XIcon } from '@ui/icon/icons';
import { ZenInput } from '@ui/input';
import { ZenPageHeader } from '@ui/page-header';
import { ZenTextarea } from '@ui/textarea';
import { ZenToastService } from '@ui/toast';
import { map } from 'rxjs';

import { EditorAttributionSection } from '../../components/editor-attribution-section/editor-attribution-section';
import { EditorIngredientsSection } from '../../components/editor-ingredients-section/editor-ingredients-section';
import { EditorStepsSection } from '../../components/editor-steps-section/editor-steps-section';
import { MEAL_SLOT_OPTIONS } from '../../models/meal-slot.meta';
import {
  createDefaultIngredientRow,
  createDefaultStepRow,
  createEmptyRecipeFormModel,
  createRecipeFormSchema,
  type RecipeFormModel,
  type RecipeIngredientFormRow,
  recipeResponseToFormModel,
  type RecipeStepFormRow,
  toCreateRecipePayload,
  toUpdateRecipePayload,
} from '../../models/recipe-editor.form';
import { EQUIPMENT_TYPES, normalizeRecipeTag, SUGGESTED_TAG_KEYS } from '../../models/recipe-editor.meta';
import { RecipesStore } from '../../store/recipes.store';

@Component({
  selector: 'app-recipe-editor',
  imports: [
    RouterLink,
    TranslocoPipe,
    FormRoot,
    FormField,
    ZenPageHeader,
    ZenButton,
    ZenChip,
    ZenChipGroup,
    ZenDetails,
    ZenDetailsHint,
    ZenIcon,
    ZenInput,
    ZenTextarea,
    ZenAlert,
    RecipePhoto,
    EquipmentIcon,
    EditorAttributionSection,
    EditorIngredientsSection,
    EditorStepsSection,
  ],
  templateUrl: './recipe-editor.html',
  styleUrl: './recipe-editor.scss',
})
export default class RecipeEditorView {
  readonly store = inject(RecipesStore);
  readonly editRecipeId = signal<string | null>(null);
  readonly isEditMode = computed(() => this.editRecipeId() !== null);
  readonly submitError = signal<string | null>(null);
  readonly tagDraft = signal<string>('');
  readonly model = signal<RecipeFormModel>(createEmptyRecipeFormModel());

  readonly recipeForm = form(this.model, schemaPath => {
    applyZodSchema(
      schemaPath,
      createRecipeFormSchema(() => true)
    );
  });

  readonly namedIngredients = computed(() =>
    this.model()
      .ingredients.filter(ing => ing.customName.trim().length > 0)
      .map(ing => ({ id: ing.id, label: ing.customName.trim() }))
  );

  protected readonly mealSlotOptions = MEAL_SLOT_OPTIONS;
  protected readonly equipmentTypes = EQUIPMENT_TYPES;

  protected readonly unselectedSuggestedTags = computed(() => {
    void this.#activeLang();
    return SUGGESTED_TAG_KEYS.map(key => this.#transloco.translate(key).trim()).filter(
      label => label.length > 0 && !this.hasTag(label)
    );
  });

  protected readonly arrowLeftIcon = ArrowLeftIcon;
  protected readonly checkIcon = CheckIcon;
  protected readonly chevronDownIcon = ChevronDownIcon;
  protected readonly plusIcon = PlusIcon;
  protected readonly xIcon = XIcon;

  protected readonly backLink = computed(() => {
    const id = this.editRecipeId();
    return id ? ['/recipes', id] : ['/recipes'];
  });

  protected readonly showLoadError = computed(() => this.isEditMode() && Boolean(this.store.error()));
  protected readonly showLoadingDetail = computed(
    () => this.isEditMode() && this.store.isLoadingDetail() && !this.store.selectedRecipe()
  );

  readonly #route = inject(ActivatedRoute);
  readonly #router = inject(Router);
  readonly #transloco = inject(TranslocoService);
  readonly #toast = inject(ZenToastService);
  readonly #destroyRef = inject(DestroyRef);
  readonly #activeLang = toSignal(this.#transloco.langChanges$, { initialValue: this.#transloco.getActiveLang() });
  #loadedRecipeId: string | null = null;

  constructor() {
    this.#route.paramMap
      .pipe(
        map(params => params.get('id')),
        takeUntilDestroyed(this.#destroyRef)
      )
      .subscribe(id => {
        this.submitError.set(null);
        this.editRecipeId.set(id);
        this.#loadedRecipeId = null;

        if (id) {
          this.store.loadRecipeById(id);
        } else {
          this.store.clearSelectedRecipe();
          this.model.set(createEmptyRecipeFormModel());
        }
      });

    effect(() => {
      const targetId = this.editRecipeId();
      const loaded = this.store.selectedRecipe();
      if (targetId && loaded?.id === targetId && this.#loadedRecipeId !== loaded.id) {
        this.#loadedRecipeId = loaded.id;
        untracked(() => {
          this.model.set(recipeResponseToFormModel(loaded));
        });
      }
    });

    this.#destroyRef.onDestroy(() => {
      this.store.clearSelectedRecipe();
    });
  }

  isMealSlotSelected(slot: MealSlot): boolean {
    return this.model().defaultSlots.includes(slot);
  }

  onMealSlotsChange(value: ChipGroupValue): void {
    const items = Array.isArray(value) ? value : value ? [value] : [];
    const nextSlots: MealSlot[] = [];
    for (const item of items) {
      const parsed = MealSlotSchema.safeParse(item);
      if (parsed.success && !nextSlots.includes(parsed.data)) {
        nextSlots.push(parsed.data);
      }
    }
    this.model.update(current => ({ ...current, defaultSlots: nextSlots }));
  }

  setOriginType(sourceType: RecipeOriginType): void {
    this.model.update(current => ({
      ...current,
      sourceType,
      isPublic: sourceType === 'imported' ? false : current.isPublic,
    }));
  }

  isEquipmentSelected(type: EquipmentType): boolean {
    return this.model().equipment.includes(type);
  }

  toggleEquipment(type: EquipmentType): void {
    this.model.update(current => {
      const exists = current.equipment.includes(type);
      return {
        ...current,
        equipment: exists ? current.equipment.filter(item => item !== type) : [...current.equipment, type],
      };
    });
  }

  onTagDraftInput(value: string | number | null): void {
    this.tagDraft.set(value === null ? '' : String(value));
  }

  onTagKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' && event.key !== ',') return;
    event.preventDefault();
    this.addTagFromDraft();
  }

  addTagFromDraft(): void {
    const normalized = normalizeRecipeTag(this.tagDraft());
    if (!normalized) return;
    this.addTagValue(normalized);
    this.tagDraft.set('');
  }

  addSuggestedTag(label: string): void {
    const normalized = normalizeRecipeTag(label);
    if (!normalized) return;
    this.addTagValue(normalized);
  }

  hasTag(tag: string): boolean {
    const lower = tag.toLowerCase();
    return this.model().tags.some(item => item.toLowerCase() === lower);
  }

  removeTag(tag: string): void {
    const lower = tag.toLowerCase();
    this.model.update(current => ({
      ...current,
      tags: current.tags.filter(item => item.toLowerCase() !== lower),
    }));
  }

  addIngredient(): void {
    this.model.update(current => ({
      ...current,
      ingredients: [...current.ingredients, createDefaultIngredientRow()],
    }));
  }

  removeIngredient(id: string): void {
    this.model.update(current => ({
      ...current,
      ingredients: current.ingredients.filter(item => item.id !== id),
      steps: current.steps.map(step => ({
        ...step,
        ingredientIds: step.ingredientIds.filter(ingId => ingId !== id),
      })),
    }));
  }

  appendParsedIngredients(parsed: readonly RecipeIngredientFormRow[]): void {
    this.model.update(current => {
      const hasOnlySingleBlankRow =
        current.ingredients.length === 1 &&
        !current.ingredients[0]?.customName.trim() &&
        !current.ingredients[0]?.productId;
      return {
        ...current,
        ingredients: hasOnlySingleBlankRow ? [...parsed] : [...current.ingredients, ...parsed],
      };
    });
  }

  addStep(): void {
    this.model.update(current => ({
      ...current,
      steps: [...current.steps, createDefaultStepRow(current.steps.length)],
    }));
  }

  removeStep(stepId: string): void {
    this.model.update(current => ({
      ...current,
      steps: this.#resequenceSteps(current.steps.filter(step => step.id !== stepId)),
    }));
  }

  moveStep(index: number, delta: -1 | 1): void {
    const target = index + delta;
    this.model.update(current => {
      if (target < 0 || target >= current.steps.length) return current;
      const copy = [...current.steps];
      const currentItem = copy[index];
      const swapItem = copy[target];
      if (!currentItem || !swapItem) return current;
      copy[index] = swapItem;
      copy[target] = currentItem;
      return {
        ...current,
        steps: this.#resequenceSteps(copy),
      };
    });
  }

  toggleStepIngredient(stepId: string, ingredientId: string): void {
    this.model.update(current => ({
      ...current,
      steps: current.steps.map(step => {
        if (step.id !== stepId) return step;
        const exists = step.ingredientIds.includes(ingredientId);
        return {
          ...step,
          ingredientIds: exists
            ? step.ingredientIds.filter(id => id !== ingredientId)
            : [...step.ingredientIds, ingredientId],
        };
      }),
    }));
  }

  onSubmit(): void {
    this.submitError.set(null);
    void submit(this.recipeForm, () => {
      this.#persistRecipe();
      return Promise.resolve(undefined);
    });
  }

  addTagValue(tag: string): void {
    this.model.update(current => {
      if (current.tags.length >= 20) return current;
      const lower = tag.toLowerCase();
      if (current.tags.some(item => item.toLowerCase() === lower)) return current;
      return {
        ...current,
        tags: [...current.tags, tag],
      };
    });
  }

  #persistRecipe(): void {
    const current = this.model();
    const editId = this.editRecipeId();

    if (editId) {
      this.store.updateRecipe({
        id: editId,
        input: toUpdateRecipePayload(current, true),
        onSuccess: saved => {
          this.#toast.success(this.#transloco.translate('RECIPE_EDITOR.SAVE_UPDATED_TOAST'));
          void this.#router.navigate(['/recipes', saved.id]);
        },
        onError: message => {
          this.submitError.set(this.#resolveErrorMessage(message));
        },
      });
      return;
    }

    this.store.createRecipe({
      input: toCreateRecipePayload(current, true),
      onSuccess: saved => {
        this.#toast.success(this.#transloco.translate('RECIPE_EDITOR.SAVE_CREATED_TOAST'));
        void this.#router.navigate(['/recipes', saved.id]);
      },
      onError: message => {
        this.submitError.set(this.#resolveErrorMessage(message));
      },
    });
  }

  #resequenceSteps(steps: readonly RecipeStepFormRow[]): RecipeStepFormRow[] {
    const orderById = new Map<string, number>();
    steps.forEach((step, idx) => orderById.set(step.id, idx));

    return steps.map((step, index) => {
      const depOrder = step.dependsOnStepId ? orderById.get(step.dependsOnStepId) : undefined;
      const validDependency = depOrder !== undefined && depOrder < index ? step.dependsOnStepId : '';
      return {
        ...step,
        order: index,
        dependsOnStepId: validDependency,
      };
    });
  }

  #resolveErrorMessage(messageOrKey: string): string {
    if (messageOrKey.startsWith('ERRORS.')) {
      return this.#transloco.translate(messageOrKey);
    }
    return messageOrKey;
  }
}
