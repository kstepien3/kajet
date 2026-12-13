import { marker } from '@jsverse/transloco-keys-manager/marker';
import type { MealSlot } from '@kajet/shared-contracts';
import { AppleIcon, CoffeeIcon, MoonIcon, UtensilsIcon } from '@ui/icon/icons';

export interface MealSlotMeta {
  readonly id: MealSlot;
  readonly labelKey: string;
  readonly icon: string;
}

export const MEAL_SLOT_META: Record<MealSlot, MealSlotMeta> = {
  breakfast: {
    id: 'breakfast',
    labelKey: marker('MEAL_SLOT.BREAKFAST'),
    icon: CoffeeIcon,
  },
  lunch_dinner: {
    id: 'lunch_dinner',
    labelKey: marker('MEAL_SLOT.LUNCH_DINNER'),
    icon: UtensilsIcon,
  },
  supper: {
    id: 'supper',
    labelKey: marker('MEAL_SLOT.SUPPER'),
    icon: MoonIcon,
  },
  snack_other: {
    id: 'snack_other',
    labelKey: marker('MEAL_SLOT.SNACK_OTHER'),
    icon: AppleIcon,
  },
};

export const MEAL_SLOT_OPTIONS: readonly MealSlotMeta[] = [
  MEAL_SLOT_META.breakfast,
  MEAL_SLOT_META.lunch_dinner,
  MEAL_SLOT_META.supper,
  MEAL_SLOT_META.snack_other,
];
