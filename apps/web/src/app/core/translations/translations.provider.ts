import { type EnvironmentProviders, inject, Injectable, InjectionToken, type Provider } from '@angular/core';
import { provideTransloco, type Translation, type TranslocoLoader, type TranslocoOptions } from '@jsverse/transloco';
import { type Observable, of } from 'rxjs';

import { defaultTranslocoConfig } from './translations.config';
import { TranslocoHttpLoader } from './translations.loader';

export const translationsProvider = provideTransloco({
  config: defaultTranslocoConfig,
  loader: TranslocoHttpLoader,
});

export const TEST_TRANSLATION_OVERRIDES = new InjectionToken<Record<string, Translation>>('TEST_TRANSLATION_OVERRIDES');

@Injectable()
export class TestTranslationsLoader implements TranslocoLoader {
  readonly #overrides = inject(TEST_TRANSLATION_OVERRIDES, { optional: true });

  getTranslation(lang: string): Observable<Translation> {
    const base: Record<string, Translation> = {
      en: {
        AUTH: {
          CREATE_ACCOUNT: 'Create account',
          CREATING_ACCOUNT: 'Creating account...',
          DISPLAY_NAME: 'Display name',
          DISPLAY_NAME_PLACEHOLDER: 'e.g. Anna Kowalska',
          EMAIL: 'Email',
          EMAIL_PLACEHOLDER: 'name@example.com',
          HAVE_ACCOUNT: 'Already have an account?',
          INITIALS: 'Initials',
          INITIALS_HINT: 'Shown on shared shopping items (optional, max 4 chars)',
          INITIALS_PLACEHOLDER: 'AK',
          LOGIN_SUBTITLE: 'Open your family cookbook, meal plan, and shopping list.',
          LOGIN_TITLE: 'Sign in to Kajet',
          NO_ACCOUNT: 'New to Kajet?',
          PASSWORD: 'Password',
          PASSWORD_HINT: 'At least 8 characters',
          PASSWORD_PLACEHOLDER: 'Enter your password',
          REGISTER_SUBTITLE: 'Start your personal cookbook and default Household.',
          REGISTER_TITLE: 'Create your Kajet account',
          SIGN_IN: 'Sign in',
          SIGNING_IN: 'Signing in...',
        },
        COMMON: { CANCEL: 'Cancel', LOGOUT: 'Sign out', SAVE: 'Save' },
        ERRORS: { UPDATE_FAILED: 'Could not save your preferences.' },
        NAV: {
          ADD_RECIPE: 'Add Recipe',
          ADD_SHORT: '+ Add',
          MAIN_NAVIGATION: 'Main navigation',
          MEAL_PLAN: 'Meal Plan',
          PLAN_SHORT: 'Plan',
          PROFILE: 'Profile',
          PROFILE_SHORT: 'Profile',
          RECIPES: 'Recipes',
          RECIPES_SHORT: 'Recipes',
          SHOPPING_LIST: 'Shopping List',
          SHOPPING_SHORT: 'Shopping',
        },
        PROFILE: {
          APP_MODE_SUBTITLE: 'Simple Mode hides calories and macro targets for a calm cookbook experience.',
          APP_MODE_TITLE: 'Experience Mode',
          APPEARANCE_SUBTITLE: 'Warm paper light mode or warm ink dark mode.',
          APPEARANCE_TITLE: 'Theme',
          CARBS_GOAL: 'Daily carbs goal (g)',
          DISPLAY_NAME: 'Display name',
          FAT_GOAL: 'Daily fat goal (g)',
          HOUSEHOLD_ROLE: 'Your role:',
          HOUSEHOLD_SUBTITLE: 'Physical kitchen shared for Shopping List and Pantry Staples.',
          HOUSEHOLD_TITLE: 'Active Household',
          IDENTITY_TITLE: 'Member Identity',
          INITIALS: 'Initials',
          KCAL_GOAL: 'Daily calorie goal (kcal)',
          LANG_EN: 'English',
          LANG_PL: 'Polski',
          LANGUAGE: 'Language',
          MACRO_GOALS_SUBTITLE: 'Visible only in Macro Mode.',
          MACRO_GOALS_TITLE: 'Daily Macro Goals',
          PREFERENCES_TITLE: 'Language & Units',
          PROTEIN_GOAL: 'Daily protein goal (g)',
          ROLE_MEMBER: 'Member',
          ROLE_OWNER: 'Owner',
          SAVE_SUCCESS: 'Preferences saved',
          SAVING: 'Saving...',
          SESSION_SUBTITLE: 'Sign out of Kajet on this device.',
          SESSION_TITLE: 'Session',
          SUBTITLE: 'Manage your Member identity, Simple/Macro Mode, language, theme, and Household.',
          TITLE: 'Profile & Preferences',
          UNIT_IMPERIAL: 'Imperial (oz, fl oz)',
          UNIT_METRIC: 'Metric (g, ml, kcal)',
          UNIT_SYSTEM: 'Unit system',
        },
        SHELL: {
          MACRO_MODE: 'Macro Mode',
          MACRO_MODE_HINT: 'Daily kcal and macro targets visible',
          SIMPLE_MODE: 'Simple Mode',
          SIMPLE_MODE_HINT: 'Calories and macros hidden',
        },
        SITE: { NAME: 'Kajet' },
        THEME: { DARK: 'Dark', LIGHT: 'Light', SYSTEM: 'System' },
      },
      pl: {
        COMMON: { CANCEL: 'Anuluj', LOGOUT: 'Wyloguj się', SAVE: 'Zapisz' },
        NAV: { MAIN_NAVIGATION: 'Główna nawigacja' },
        PROFILE: { LANG_EN: 'English', LANG_PL: 'Polski', SAVE_SUCCESS: 'Zapisano ustawienia' },
        SITE: { NAME: 'Kajet' },
        THEME: { DARK: 'Ciemny', LIGHT: 'Jasny', SYSTEM: 'Systemowy' },
      },
    };

    const targetBase = base[lang] ?? base['en'];
    const targetOverride = this.#overrides?.[lang] ?? {};

    return of({
      ...targetBase,
      ...targetOverride,
    });
  }
}

export function provideTestTranslations(
  options?: Partial<TranslocoOptions>,
  customTranslations?: Record<string, Translation>
): (EnvironmentProviders | Provider)[] {
  const providers: (EnvironmentProviders | Provider)[] = [
    ...provideTransloco({
      config: {
        availableLangs: ['en', 'pl'],
        defaultLang: 'en',
        ...options?.config,
      },
      loader: options?.loader ?? TestTranslationsLoader,
      ...options,
    }),
  ];

  if (customTranslations) {
    providers.push({
      provide: TEST_TRANSLATION_OVERRIDES,
      useValue: customTranslations,
    });
  }

  return providers;
}
