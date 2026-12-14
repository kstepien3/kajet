import { Component, computed, inject, input, output, viewChildren } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { type FieldTree, FormField } from '@angular/forms/signals';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import type { StepMentionIngredientInput } from '@kajet/nutrition-engine';
import { ZenAlert } from '@ui/alert';
import { ZenButton } from '@ui/button';
import { ZenChip } from '@ui/chip';
import { ZenIcon } from '@ui/icon';
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, Trash2Icon } from '@ui/icon/icons';
import { ZenInput } from '@ui/input';
import { ZenSelect } from '@ui/select';
import { ZenSwitch } from '@ui/switch';

import { errorsWhenDirtyOrTouched } from '../../models/recipe-editor.field-errors';
import type { RecipeStepFormRow } from '../../models/recipe-editor.types';
import { StepMentionInput } from '../step-mention-input/step-mention-input';

interface EarlierStepOption {
  readonly id: string;
  readonly label: string;
}

interface StepViewModel {
  readonly earlierOptions: readonly EarlierStepOption[];
  readonly ingredientSelectedMap: Partial<Record<string, boolean>>;
}

@Component({
  selector: 'app-editor-steps-section',
  imports: [
    TranslocoPipe,
    FormField,
    ZenAlert,
    ZenButton,
    ZenChip,
    ZenIcon,
    ZenInput,
    ZenSelect,
    ZenSwitch,
    StepMentionInput,
  ],
  templateUrl: './editor-steps-section.html',
  styleUrl: './editor-steps-section.scss',
})
export class EditorStepsSection {
  readonly stepsField = input.required<FieldTree<readonly RecipeStepFormRow[]>>();
  readonly ingredients = input.required<readonly StepMentionIngredientInput[]>();

  readonly addStep = output<void>();
  readonly removeStep = output<string>();
  readonly moveStep = output<{ readonly index: number; readonly delta: -1 | 1 }>();

  protected readonly mentionInputs = viewChildren(StepMentionInput);

  protected readonly steps = computed(() => this.stepsField()().value());

  protected readonly collectionErrors = computed(() => errorsWhenDirtyOrTouched(this.stepsField()()));

  protected readonly arrowDownIcon = ArrowDownIcon;
  protected readonly arrowUpIcon = ArrowUpIcon;
  protected readonly plusIcon = PlusIcon;
  protected readonly trashIcon = Trash2Icon;

  protected readonly stepViewModels = computed<readonly StepViewModel[]>(() => {
    void this.#activeLang();
    const allSteps = this.steps();
    return allSteps.map((step, idx) => ({
      earlierOptions: this.#earlierStepOptions(allSteps, idx),
      ingredientSelectedMap: this.#ingredientSelectionMap(step),
    }));
  });

  readonly #transloco = inject(TranslocoService);
  readonly #activeLang = toSignal(this.#transloco.langChanges$, {
    initialValue: this.#transloco.getActiveLang(),
  });

  protected insertStepIngredient(stepIndex: number, ingredientId: string, chip?: ZenChip): void {
    const inputCmp = this.mentionInputs().at(stepIndex);
    inputCmp?.insertIngredient(ingredientId);
    chip?.selected.set(true);
  }

  #earlierStepOptions(allSteps: readonly RecipeStepFormRow[], idx: number): readonly EarlierStepOption[] {
    return allSteps.slice(0, idx).map((earlier, eIdx) => {
      const base = this.#transloco.translate('RECIPE_EDITOR.STEP_NUMBER_TITLE', { number: eIdx + 1 });
      return {
        id: earlier.id,
        label: earlier.label ? `${base} — ${earlier.label}` : base,
      };
    });
  }

  #ingredientSelectionMap(step: RecipeStepFormRow): Partial<Record<string, boolean>> {
    const selectedMap: Partial<Record<string, boolean>> = {};
    for (const id of step.ingredientIds) {
      selectedMap[id] = true;
    }
    return selectedMap;
  }
}
