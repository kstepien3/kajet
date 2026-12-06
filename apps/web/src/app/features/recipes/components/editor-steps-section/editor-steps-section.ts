import { Component, computed, inject, input, output } from '@angular/core';
import { type FieldTree, FormField } from '@angular/forms/signals';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ZenAlert } from '@ui/alert';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, Trash2Icon } from '@ui/icon/icons';
import { ZenInput } from '@ui/input';
import { ZenSelect } from '@ui/select';
import { ZenSwitch } from '@ui/switch';
import { ZenTextarea } from '@ui/textarea';

import type { RecipeStepFormRow } from '../../models/recipe-editor.form';

export interface NamedIngredientOption {
  readonly id: string;
  readonly label: string;
}

@Component({
  selector: 'app-editor-steps-section',
  imports: [TranslocoPipe, FormField, ZenAlert, ZenButton, ZenIcon, ZenInput, ZenSelect, ZenSwitch, ZenTextarea],
  templateUrl: './editor-steps-section.html',
  styleUrl: './editor-steps-section.scss',
})
export class EditorStepsSection {
  readonly stepsField = input.required<FieldTree<readonly RecipeStepFormRow[]>>();
  readonly namedIngredients = input.required<readonly NamedIngredientOption[]>();

  readonly addStep = output<void>();
  readonly removeStep = output<string>();
  readonly moveStep = output<{ readonly index: number; readonly delta: -1 | 1 }>();
  readonly toggleIngredient = output<{ readonly stepId: string; readonly ingredientId: string }>();

  protected readonly steps = computed(() => this.stepsField()().value());

  protected readonly collectionErrors = computed(() => {
    const state = this.stepsField()();
    return state.invalid() && (state.touched() || state.dirty()) ? state.errors() : [];
  });

  protected readonly arrowDownIcon = ArrowDownIcon;
  protected readonly arrowUpIcon = ArrowUpIcon;
  protected readonly plusIcon = PlusIcon;
  protected readonly trashIcon = Trash2Icon;

  readonly #transloco = inject(TranslocoService);

  protected earlierStepsFor(index: number): readonly RecipeStepFormRow[] {
    return this.steps().slice(0, index);
  }

  protected earlierStepOptionLabel(step: RecipeStepFormRow, index: number): string {
    const base = this.#transloco.translate('RECIPE_EDITOR.STEP_NUMBER_TITLE', { number: index + 1 });
    return step.label ? `${base} — ${step.label}` : base;
  }

  protected timerHint(seconds: number | null): string {
    if (seconds === null || seconds <= 0) return '';
    return this.#transloco.translate('RECIPE_EDITOR.STEP_TIMER_PREVIEW', {
      min: Math.floor(seconds / 60),
      sec: seconds % 60,
    });
  }

  protected stepUsesIngredient(step: RecipeStepFormRow, ingredientId: string): boolean {
    return step.ingredientIds.includes(ingredientId);
  }
}
