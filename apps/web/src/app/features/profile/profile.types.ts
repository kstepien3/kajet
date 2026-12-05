import type { Language, UnitSystem } from '@kajet/shared-contracts';

export interface ProfileFormModel {
  displayName: string;
  language: Language;
  unitSystem: UnitSystem;
  dailyKcalGoal: number | null;
  dailyProteinGoal: number | null;
  dailyCarbsGoal: number | null;
  dailyFatGoal: number | null;
}
