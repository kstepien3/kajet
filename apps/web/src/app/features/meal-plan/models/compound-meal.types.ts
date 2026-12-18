import type { CompoundMealComponent, MealPlanEntryResponse, MealSlot, SupermarketAisle } from '@kajet/shared-contracts';

/** Which catalogue a component row links to; `adhoc` rows carry no link at all. */
export type CompoundComponentSource = 'recipe' | 'product' | 'adhoc';

/**
 * UI-friendly Compound Meal component row: nullable macro inputs and `''`-before-pick
 * ids, normalized to the strict `CompoundMealComponent` contract shape by
 * `toValidatableBuilderInput` before Zod validation.
 */
export interface CompoundComponentFormRow {
  readonly id: string;
  readonly source: CompoundComponentSource;
  /** Selected Recipe/Product uuid; `''` for ad-hoc rows and before a pick. */
  readonly sourceId: string;
  readonly label: string;
  /** Personal grams eaten; `null` until entered (the contract requires positive). */
  readonly eatGrams: number | null;
  readonly stepGrams: 25 | 50;
  readonly aisle: SupermarketAisle;
  readonly macrosKcal: number | null;
  readonly macrosProteinG: number | null;
  readonly macrosCarbsG: number | null;
  readonly macrosFatG: number | null;
}

/** Signal Forms model of `CompoundMealBuilderDialog`. */
export interface CompoundMealBuilderFormModel {
  readonly customLabel: string;
  readonly components: readonly CompoundComponentFormRow[];
}

/** Validated output of the builder form schema (contract component shapes). */
export interface CompoundMealBuilderOutput {
  readonly customLabel?: string;
  readonly components: readonly CompoundMealComponent[];
}

/** Data `CompoundMealBuilderDialog` opens with: a create target or an edited entry. */
export type CompoundMealBuilderData =
  | {
      readonly mode: 'create';
      readonly planDate: string;
      readonly slot: MealSlot;
      /** Closes a parent dialog (Add Meal to Slot) after a successful create. */
      readonly onSaved?: () => void;
    }
  | {
      readonly mode: 'edit';
      readonly entry: MealPlanEntryResponse;
    };
