import { marker } from '@jsverse/transloco-keys-manager/marker';
import type { LighterSwapCandidate, MealPlanEntryResponse } from '@kajet/shared-contracts';

import type {
  LighterTargetOption,
  LighterViewModel,
  LighterViewModelDeps,
  SuggestionRowModel,
} from './swap-and-suggest-dialog.types';

/**
 * Translated strings assembled here (lighter rows, callout copy, target labels). `marker`
 * keeps them visible to the i18n key manager, which cannot scan `translate()` literals alone.
 */
const LIGHTER_MESSAGES = {
  cutAtLeast: marker('MEAL_PLAN.CUT_AT_LEAST_KCAL'),
  currently: marker('MEAL_PLAN.CURRENTLY_KCAL'),
  lighterTargetOption: marker('MEAL_PLAN.LIGHTER_TARGET_OPTION'),
  lighterTargetOptionSimple: marker('MEAL_PLAN.LIGHTER_TARGET_OPTION_SIMPLE'),
  onePortion: marker('MEAL_PLAN.ONE_PORTION_SUFFIX'),
  replacing: marker('MEAL_PLAN.REPLACING_LABEL'),
  savings: marker('MEAL_PLAN.SAVINGS_BADGE'),
  swapShort: marker('MEAL_PLAN.SWAP_SHORT'),
} as const;

/**
 * Entries eligible as lighter-swap retarget options: owned Recipe entries of the day that
 * are not eating-out and carry computed macros (Quick entries and Compound Meals have no
 * per-portion swap semantics here).
 */
function qualifiesAsTarget(entry: MealPlanEntryResponse): boolean {
  return !entry.eatingOut && entry.entryKind === 'recipe' && entry.recipeId !== null && entry.computedMacros !== null;
}

/**
 * Builds the lighter-mode presentation API on top of the dialog's services: candidates are
 * always re-sorted by calorie savings (the server sorts too, but the dialog must not depend
 * on it), the self-reduction row carries the '(1 portion)' cue, and every kcal string is
 * `null` in Simple Mode (Parents Test).
 */
export function createLighterViewModel(deps: LighterViewModelDeps): LighterViewModel {
  const { translate, isMacroMode, formatNumber, timeText, slotLabel, entryTitle } = deps;

  const rowId = (candidate: LighterSwapCandidate): string =>
    candidate.kind === 'self_reduction' ? 'self_reduction' : candidate.recipeId;

  const buildRow = (candidate: LighterSwapCandidate): SuggestionRowModel => ({
    id: rowId(candidate),
    imageUrl: candidate.imageUrl,
    title: candidate.title,
    titleSuffix: candidate.kind === 'self_reduction' ? translate(LIGHTER_MESSAGES.onePortion) : null,
    timeText: timeText(candidate.totalTimeMinutes),
    kcalText: isMacroMode() ? `${formatNumber(candidate.kcal)} ${translate('MACROS.KCAL_UNIT')}` : null,
    cueText: null,
    savingsText: isMacroMode()
      ? translate(LIGHTER_MESSAGES.savings, { kcal: formatNumber(candidate.kcalSaved) })
      : null,
    fitsDailyGoal: candidate.fitsDailyGoal,
    actionLabel: translate(LIGHTER_MESSAGES.swapShort),
  });

  const buildTargetLabel = (entry: MealPlanEntryResponse): string => {
    const slot = slotLabel(entry.slot);
    const title = entryTitle(entry);
    if (!isMacroMode()) return translate(LIGHTER_MESSAGES.lighterTargetOptionSimple, { slot, title });
    return translate(LIGHTER_MESSAGES.lighterTargetOption, {
      slot,
      title,
      kcal: formatNumber(entry.computedMacros?.kcal ?? 0),
    });
  };

  return {
    rows: (response): readonly SuggestionRowModel[] =>
      response ? [...response.candidates].sort((a, b) => b.kcalSaved - a.kcalSaved).map(buildRow) : [],

    rowId,

    kcalLine: (response): string | null => {
      if (!response || !isMacroMode()) return null;
      const current = translate(LIGHTER_MESSAGES.currently, { kcal: formatNumber(response.currentKcal) });
      if (response.overKcal <= 0) return current;
      return `${current} · ${translate(LIGHTER_MESSAGES.cutAtLeast, { kcal: formatNumber(response.overKcal) })}`;
    },

    replacingLabel: slot => translate(LIGHTER_MESSAGES.replacing, { slot: slotLabel(slot) }),

    targetOptions: (entries): readonly LighterTargetOption[] =>
      entries.filter(qualifiesAsTarget).map(entry => ({ entryId: entry.id, label: buildTargetLabel(entry) })),
  };
}
