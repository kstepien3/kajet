/** Daily macro goals as the docked MacroFooter consumes them; each field is nullable. */
export interface MacroFooterGoals {
  kcal: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
}

/** One rendered bar of the 1-row 4-bar MacroFooter (Kcal, P, C, F). */
export interface MacroFooterBar {
  readonly id: 'kcal' | 'protein' | 'carbs' | 'fat';
  readonly labelKey: string;
  readonly shortLabelKey: string;
  /** `Intl.NumberFormat`-formatted `val`, or `val/goal` plus unit when goals exist. */
  readonly valueText: string;
  readonly hasGoal: boolean;
  readonly fillPercent: number;
  readonly isOver: boolean;
}

/** Per-macro inputs (labels, day value, goal, unit) feeding one `MacroFooterBar`. */
export interface MacroFooterDescriptor {
  readonly id: MacroFooterBar['id'];
  readonly labelKey: string;
  readonly shortLabelKey: string;
  readonly value: number;
  readonly goal: number | null;
  readonly unit: string;
}

/**
 * The over-limit Lighter Swap trigger (issue #73): the highest-kcal qualifying Recipe entry
 * of the selected day plus how far the day sits over its kcal goal. `null` hides the trigger.
 */
export interface MacroFooterLighterTrigger {
  readonly entryId: string;
  readonly overKcal: number;
}
