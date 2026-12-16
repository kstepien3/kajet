import { Component, computed, DestroyRef, effect, inject, signal, untracked, viewChildren } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { form, FormField, FormRoot, hidden, submit, validate } from '@angular/forms/signals';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import {
  extractMentionedIngredientIds,
  type StepMentionIngredientInput,
  stripDeletedIngredientMentions,
} from '@kajet/nutrition-engine';
import { type EquipmentType, type MealSlot, type RecipeOriginType, type RecipeResponse } from '@kajet/shared-contracts';
import { EquipmentIcon, MealSlotPicker, RecipePhoto } from '@shared/components';
import { applyZodSchema } from '@shared/forms';
import { ZenAlert } from '@ui/alert';
import { ZenButton } from '@ui/button';
import { ZenDetails, ZenDetailsHint } from '@ui/details';
import { ZenIcon } from '@ui/icon';
import { ArrowLeftIcon, CheckIcon, ChevronDownIcon } from '@ui/icon/icons';
import { ZenInput } from '@ui/input';
import { ZenPageHeader } from '@ui/page-header';
import { ZenTextarea } from '@ui/textarea';
import { ZenToastService } from '@ui/toast';
import { map } from 'rxjs';

import { AuthStore } from '@/core/auth';

import { EditorAttributionSection } from '../../components/editor-attribution-section/editor-attribution-section';
import { EditorIngredientsSection } from '../../components/editor-ingredients-section/editor-ingredients-section';
import { EditorStepsSection } from '../../components/editor-steps-section/editor-steps-section';
import { RecipeTagInput } from '../../components/recipe-tags';
import {
  createDefaultIngredientRow,
  createDefaultStepRow,
  createEmptyRecipeFormModel,
  createRecipeFormSchema,
  recipeResponseToFormModel,
  toCreateRecipePayload,
  toUpdateRecipePayload,
} from '../../models/recipe-editor.form';
import { EQUIPMENT_TYPES, UNIT_LABEL_KEYS } from '../../models/recipe-editor.meta';
import type { RecipeFormModel, RecipeIngredientFormRow, RecipeStepFormRow } from '../../models/recipe-editor.types';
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
    ZenDetails,
    ZenDetailsHint,
    ZenIcon,
    ZenInput,
    ZenTextarea,
    ZenAlert,
    RecipePhoto,
    EquipmentIcon,
    MealSlotPicker,
    EditorAttributionSection,
    EditorIngredientsSection,
    EditorStepsSection,
    RecipeTagInput,
  ],
  templateUrl: './recipe-editor.html',
  styleUrl: './recipe-editor.scss',
})
export default class RecipeEditorView {
  readonly store = inject(RecipesStore);
  readonly isMacroMode = computed(() => this.#authStore.isMacroMode());
  readonly editRecipeId = signal<string | null>(null);
  readonly isEditMode = computed(() => this.editRecipeId() !== null);
  readonly submitError = signal<string | null>(null);
  readonly model = signal<RecipeFormModel>(createEmptyRecipeFormModel());

  readonly recipeForm = form(this.model, schemaPath => {
    applyZodSchema(schemaPath, createRecipeFormSchema());
    hidden(schemaPath.perPortionMacrosOverride, { when: () => !this.isMacroMode() });
    // A partially typed step timer sanitises to '' in the browser and would be
    // silently dropped on save; block submit and surface it instead. Read the
    // section's computed directly — an effect would race the submit click.
    validate(schemaPath.steps, () => {
      const numbers = this.stepsSection()[0]?.incompleteTimerStepNumbers() ?? [];
      return numbers.length > 0
        ? {
            kind: 'validation' as const,
            message: this.#transloco.translate('RECIPE_EDITOR.STEP_TIMERS_INCOMPLETE', {
              steps: numbers.join(', '),
            }),
          }
        : undefined;
    });
  });

  readonly stepIngredients = computed<readonly StepMentionIngredientInput[]>(() => {
    void this.#activeLang();
    return this.model()
      .ingredients.filter(ing => ing.customName.trim().length > 0)
      .map(ing => ({
        id: ing.id,
        name: ing.customName.trim(),
        unit: ing.unit,
        unitLabel: this.#transloco.translate(UNIT_LABEL_KEYS[ing.unit]),
      }));
  });

  protected readonly equipmentTypes = EQUIPMENT_TYPES;
  protected readonly selectedEquipmentMap = computed<Partial<Record<EquipmentType, boolean>>>(() => {
    const equipmentMap: Partial<Record<EquipmentType, boolean>> = {};
    for (const eq of this.model().equipment) {
      equipmentMap[eq] = true;
    }
    return equipmentMap;
  });

  protected readonly arrowLeftIcon = ArrowLeftIcon;
  protected readonly checkIcon = CheckIcon;
  protected readonly chevronDownIcon = ChevronDownIcon;

  protected readonly backLink = computed(() => {
    const id = this.editRecipeId();
    return id ? ['/recipes', id] : ['/recipes'];
  });

  protected readonly showLoadError = computed(() => this.isEditMode() && Boolean(this.store.error()));
  protected readonly showLoadingDetail = computed(
    () => this.isEditMode() && this.store.isLoadingDetail() && !this.store.selectedRecipe()
  );

  // ES-private is not an option here: Angular's viewChildren rejects `#` fields (NG1053).
  private readonly stepsSection = viewChildren(EditorStepsSection);

  readonly #authStore = inject(AuthStore);
  readonly #route = inject(ActivatedRoute);
  readonly #router = inject(Router);
  readonly #transloco = inject(TranslocoService);
  readonly #activeLang = toSignal(this.#transloco.langChanges$, {
    initialValue: this.#transloco.getActiveLang(),
  });
  readonly #toast = inject(ZenToastService);
  readonly #destroyRef = inject(DestroyRef);

  #loadedRecipeId: string | null = null;
  #lastMentionedByStepId = new Map<string, readonly string[]>();

  constructor() {
    this.#watchRouteParam();
    this.#watchLoadedRecipe();
    this.#watchMentionSync();

    this.#destroyRef.onDestroy(() => {
      this.store.clearSelectedRecipe();
    });
  }

  onMealSlotsChange(nextSlots: readonly MealSlot[]): void {
    this.model.update(current => ({ ...current, defaultSlots: nextSlots }));
  }

  setOriginType(sourceType: RecipeOriginType): void {
    this.model.update(current => ({
      ...current,
      sourceType,
      isPublic: sourceType === 'imported' ? false : current.isPublic,
    }));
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

  addIngredient(): void {
    this.model.update(current => ({
      ...current,
      ingredients: [...current.ingredients, createDefaultIngredientRow()],
    }));
  }

  removeIngredient(id: string): void {
    this.model.update(current => {
      const removed = current.ingredients.find(item => item.id === id);
      const trimmedName = removed?.customName.trim() ?? '';
      const removedName =
        trimmedName.length > 0 ? trimmedName : this.#transloco.translate('RECIPES.INGREDIENT_FALLBACK');
      const removedUnit = removed ? this.#transloco.translate(UNIT_LABEL_KEYS[removed.unit]) : undefined;
      return {
        ...current,
        ingredients: current.ingredients.filter(item => item.id !== id),
        steps: current.steps.map(step => ({
          ...step,
          stepText: stripDeletedIngredientMentions(step.stepText, id, removedName, removedUnit),
          ingredientIds: step.ingredientIds.filter(ingId => ingId !== id),
        })),
      };
    });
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

  onSubmit(): void {
    this.submitError.set(null);
    void submit(this.recipeForm, () => {
      this.#persistRecipe();
      return Promise.resolve(undefined);
    });
  }

  #persistRecipe(): void {
    const current = this.model();
    const editId = this.editRecipeId();

    const onSuccess = (recipe: RecipeResponse): void => {
      this.#toast.success(
        this.#transloco.translate(
          editId ? marker('RECIPE_EDITOR.SAVE_UPDATED_TOAST') : marker('RECIPE_EDITOR.SAVE_CREATED_TOAST')
        )
      );
      void this.#router.navigate(['/recipes', recipe.id]);
    };
    const onError = (errorKey: string): void => {
      this.submitError.set(this.#transloco.translate(errorKey));
    };

    if (editId) {
      this.store.updateRecipe({ id: editId, input: toUpdateRecipePayload(current), onSuccess, onError });
      return;
    }

    this.store.createRecipe({ input: toCreateRecipePayload(current), onSuccess, onError });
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

  #watchRouteParam(): void {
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
          this.#lastMentionedByStepId.clear();
          this.model.set(createEmptyRecipeFormModel());
        }
      });
  }

  #watchLoadedRecipe(): void {
    effect(() => {
      const targetId = this.editRecipeId();
      const loaded = this.store.selectedRecipe();
      if (targetId && loaded?.id === targetId && this.#loadedRecipeId !== loaded.id) {
        this.#loadedRecipeId = loaded.id;
        untracked(() => {
          this.#lastMentionedByStepId.clear();
          this.model.set(recipeResponseToFormModel(loaded));
        });
      }
    });
  }

  #watchMentionSync(): void {
    effect(() => {
      const steps = this.model().steps;
      let changed = false;
      const nextSteps = steps.map(step => {
        const mentioned = extractMentionedIngredientIds(step.stepText);
        const prevMentioned = this.#lastMentionedByStepId.get(step.id) ?? [];
        const removedFromMentions = new Set(prevMentioned.filter(id => !mentioned.includes(id)));
        const preservedLegacy = step.ingredientIds.filter(
          id => !mentioned.includes(id) && !removedFromMentions.has(id)
        );
        const nextIds = [...mentioned, ...preservedLegacy];
        this.#lastMentionedByStepId.set(step.id, mentioned);
        const same =
          nextIds.length === step.ingredientIds.length && nextIds.every((id, i) => id === step.ingredientIds[i]);
        if (same) return step;
        changed = true;
        return { ...step, ingredientIds: nextIds };
      });
      if (changed) {
        untracked(() => {
          this.model.update(current => ({ ...current, steps: nextSteps }));
        });
      }
    });
  }
}
