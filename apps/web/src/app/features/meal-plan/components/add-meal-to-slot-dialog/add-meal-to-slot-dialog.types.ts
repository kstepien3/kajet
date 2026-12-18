import type { MealSlot } from '@kajet/shared-contracts';

export interface AddMealToSlotData {
  readonly planDate: string;
  readonly slot: MealSlot;
}
