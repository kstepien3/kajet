import { marker } from '@jsverse/transloco-keys-manager/marker';
import type { ShellNavItem } from '@shared/layouts/app-shell';
import { BookOpenIcon, CalendarDaysIcon, PlusIcon, ShoppingBasketIcon, UserRoundIcon } from '@ui/icon/icons';

// Paths-only deep imports keep the feature barrels (and their page components)
// out of the shell's statically-imported graph.
import { MealPlanPaths } from '@/features/meal-plan/meal-plan.paths';
import { ProfilePaths } from '@/features/profile/profile.paths';
import { RecipesPaths } from '@/features/recipes/recipes.paths';
import { ShoppingListPaths } from '@/features/shopping-list/shopping-list.paths';

export const DESKTOP_NAV_ITEMS: readonly ShellNavItem[] = [
  {
    key: 'meal-plan',
    path: `/${MealPlanPaths.ROOT}`,
    labelKey: marker('NAV.MEAL_PLAN'),
    shortLabelKey: marker('NAV.PLAN_SHORT'),
    icon: CalendarDaysIcon,
  },
  {
    key: 'recipes',
    path: `/${RecipesPaths.ROOT}`,
    labelKey: marker('NAV.RECIPES'),
    shortLabelKey: marker('NAV.RECIPES_SHORT'),
    icon: BookOpenIcon,
    exact: true,
  },
  {
    key: 'shopping-list',
    path: `/${ShoppingListPaths.ROOT}`,
    labelKey: marker('NAV.SHOPPING_LIST'),
    shortLabelKey: marker('NAV.SHOPPING_SHORT'),
    icon: ShoppingBasketIcon,
  },
  {
    key: 'profile',
    path: `/${ProfilePaths.ROOT}`,
    labelKey: marker('NAV.PROFILE'),
    shortLabelKey: marker('NAV.PROFILE_SHORT'),
    icon: UserRoundIcon,
  },
];

export const MOBILE_BOTTOM_NAV_ITEMS: readonly ShellNavItem[] = [
  DESKTOP_NAV_ITEMS[0],
  DESKTOP_NAV_ITEMS[1],
  {
    key: 'add-recipe',
    labelKey: marker('NAV.ADD_RECIPE'),
    shortLabelKey: marker('NAV.ADD_SHORT'),
    icon: PlusIcon,
    isPrimaryAction: true,
  },
  DESKTOP_NAV_ITEMS[2],
  DESKTOP_NAV_ITEMS[3],
];
