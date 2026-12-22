import { marker } from '@jsverse/transloco-keys-manager/marker';
import type { RecipeResponse, SlotSuggestionItem } from '@kajet/shared-contracts';

import type { RowViewModel, RowViewModelDeps, SuggestionRowModel } from './swap-and-suggest-dialog.types';

/**
 * Translated strings assembled here (row action pills, slot variety cues). `marker` keeps
 * them visible to the i18n key manager, which cannot scan `translate()` literals alone.
 */
const ROW_MESSAGES = {
  addShort: marker('MEAL_PLAN.ADD_SHORT'),
  alreadyToday: marker('MEAL_PLAN.ALREADY_TODAY'),
  plannedDaysAgo: marker('MEAL_PLAN.PLANNED_DAYS_AGO'),
  plannedYesterday: marker('MEAL_PLAN.PLANNED_YESTERDAY'),
  swapShort: marker('MEAL_PLAN.SWAP_SHORT'),
} as const;

/** Cached per-portion kcal of an owned Recipe, or `null` when neither source carries macros. */
function recipeKcal(recipe: RecipeResponse): number | null {
  const macros = recipe.cachedPerPortionMacros ?? recipe.perPortionMacrosOverride;
  return macros !== null ? macros.kcal : null;
}

/**
 * Builds the Slot/Swap candidate row API on top of the dialog's services: variety cues
 * ('Already today', 'Planned N days ago') decorate Slot Suggestion rows, and every kcal
 * string is `null` in Simple Mode (Parents Test).
 */
export function createRowViewModel(deps: RowViewModelDeps): RowViewModel {
  const { translate, isMacroMode, timeText, kcalText } = deps;

  const varietyCue = (item: SlotSuggestionItem): string | null => {
    if (item.alreadyPlannedToday) return translate(ROW_MESSAGES.alreadyToday);
    const daysAgo = item.recentlyPlannedDaysAgo;
    if (daysAgo === 1) return translate(ROW_MESSAGES.plannedYesterday);
    if (daysAgo !== null) return translate(ROW_MESSAGES.plannedDaysAgo, { days: daysAgo });
    return null;
  };

  return {
    slotRow: (item): SuggestionRowModel => ({
      id: item.recipeId,
      imageUrl: item.imageUrl,
      title: item.title,
      titleSuffix: null,
      timeText: timeText(item.totalTimeMinutes),
      kcalText: isMacroMode() && item.macrosPerPortion !== null ? kcalText(item.macrosPerPortion.kcal) : null,
      cueText: varietyCue(item),
      savingsText: null,
      fitsDailyGoal: false,
      actionLabel: translate(ROW_MESSAGES.addShort),
    }),

    swapRow: (recipe): SuggestionRowModel => {
      const kcal = recipeKcal(recipe);
      return {
        id: recipe.id,
        imageUrl: recipe.imageUrl,
        title: recipe.title,
        titleSuffix: null,
        timeText: recipe.totalTimeMinutes !== undefined ? timeText(recipe.totalTimeMinutes) : null,
        kcalText: isMacroMode() && kcal !== null ? kcalText(kcal) : null,
        cueText: null,
        savingsText: null,
        fitsDailyGoal: false,
        actionLabel: translate(ROW_MESSAGES.swapShort),
      };
    },
  };
}
