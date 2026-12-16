import { Component, computed, inject, input, output, viewChildren } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { type FieldTree, FormField } from '@angular/forms/signals';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import type { StepMentionIngredientInput } from '@kajet/nutrition-engine';
import { ZenAlert } from '@ui/alert';
import { ZenButton } from '@ui/button';
import { ZenChip } from '@ui/chip';
import { ZenIcon } from '@ui/icon';
import { ArrowDownIcon, ArrowUpIcon, ClockIcon, PlusIcon, Trash2Icon } from '@ui/icon/icons';
import { ZenInput } from '@ui/input';
import { ZenSelect } from '@ui/select';
import { ZenSwitch } from '@ui/switch';

import { errorsWhenDirtyOrTouched } from '../../models/recipe-editor.field-errors';
import { secondsToTimeInput, timeInputToSeconds } from '../../models/recipe-editor.form';
import type { RecipeStepFormRow } from '../../models/recipe-editor.types';
import { StepMentionInput } from '../step-mention-input/step-mention-input';
import type { EarlierStepOption, StepViewModel } from './editor-steps-section.types';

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

  /**
   * 1-based numbers of steps whose timer input is in the native "bad input" state
   * (e.g. only the minutes segment filled: value sanitises to `''` and would be
   * silently dropped on save). One `type="time"` input per step, so the filtered
   * query order matches the step order.
   */
  readonly incompleteTimerStepNumbers = computed<readonly number[]>(() => {
    const numbers: number[] = [];
    this.zenInputs()
      .filter(input => input.type() === 'time')
      .forEach((input, idx) => {
        if (input.nativeBadInput()) numbers.push(idx + 1);
      });
    return numbers;
  });

  protected readonly mentionInputs = viewChildren(StepMentionInput);

  protected readonly steps = computed(() => this.stepsField()().value());

  protected readonly collectionErrors = computed(() => errorsWhenDirtyOrTouched(this.stepsField()()));

  /** Timer data for the section header: count of steps with a timer plus their total (hh:mm:ss). */
  protected readonly timerSummary = computed<{ readonly count: number; readonly total: string } | null>(() => {
    void this.#activeLang();
    const durations = this.steps()
      .map(step => timeInputToSeconds(step.timerDuration))
      .filter((seconds): seconds is number => seconds !== undefined);
    if (durations.length === 0) return null;
    const totalSeconds = durations.reduce((sum, seconds) => sum + seconds, 0);
    return { count: durations.length, total: secondsToTimeInput(totalSeconds) };
  });

  protected readonly arrowDownIcon = ArrowDownIcon;
  protected readonly arrowUpIcon = ArrowUpIcon;
  protected readonly clockIcon = ClockIcon;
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

  // ES-private is not an option here: Angular's viewChildren rejects `#` fields (NG1053).
  private readonly zenInputs = viewChildren(ZenInput);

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
