import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { form, FormField, FormRoot, max, maxLength, min, required, validate } from '@angular/forms/signals';
import { translateSignal, TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import type { Language, UnitSystem, UpdateUserPreferencesInput, UserProfile } from '@kajet/shared-contracts';
import { ZenAvatar } from '@ui/avatar';
import { ZenBadge } from '@ui/badge';
import { ZenButton } from '@ui/button';
import { ZenCard } from '@ui/card';
import { ZenIcon } from '@ui/icon';
import { HomeIcon, LogOutIcon, MonitorSmartphoneIcon, MoonIcon, SunIcon } from '@ui/icon/icons';
import { ZenInput } from '@ui/input';
import { ZenPageHeader } from '@ui/page-header';
import { ZenSelect } from '@ui/select';
import { ZenSwitch } from '@ui/switch';
import { ZenToastService } from '@ui/toast';

import { AuthStore } from '@/core/auth';
import { type Theme, ThemeService } from '@/core/theme';

interface ProfileFormModel {
  displayName: string;
  initials: string;
  language: Language;
  unitSystem: UnitSystem;
  dailyKcalGoal: number | null;
  dailyProteinGoal: number | null;
  dailyCarbsGoal: number | null;
  dailyFatGoal: number | null;
}

interface AppearanceThemeOption {
  readonly value: Theme;
  readonly labelKey: string;
  readonly icon: string;
}

function modelFromUser(user: UserProfile | null): ProfileFormModel {
  return {
    displayName: user?.displayName ?? '',
    initials: user?.initials ?? '',
    language: user?.language ?? 'en',
    unitSystem: user?.unitSystem ?? 'metric',
    dailyKcalGoal: user?.dailyKcalGoal ?? null,
    dailyProteinGoal: user?.dailyProteinGoal ?? null,
    dailyCarbsGoal: user?.dailyCarbsGoal ?? null,
    dailyFatGoal: user?.dailyFatGoal ?? null,
  };
}

function normalizeGoalValue(value: number | string | null): number | null {
  if (value === null || value === '') {
    return null;
  }
  const numeric = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

@Component({
  selector: 'app-profile',
  templateUrl: './profile.html',
  styleUrl: './profile.scss',
  imports: [
    ZenPageHeader,
    ZenCard,
    ZenAvatar,
    ZenBadge,
    ZenInput,
    ZenSelect,
    ZenSwitch,
    ZenButton,
    ZenIcon,
    TranslocoPipe,
    FormRoot,
    FormField,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class ProfileView {
  readonly #authStore = inject(AuthStore);
  readonly #transloco = inject(TranslocoService);
  readonly #toast = inject(ZenToastService);
  readonly themeService = inject(ThemeService);

  readonly user = this.#authStore.user;
  readonly displayName = this.#authStore.displayName;
  readonly initials = this.#authStore.initials;
  readonly userEmail = this.#authStore.userEmail;
  readonly isMacroMode = this.#authStore.isMacroMode;
  readonly activeHousehold = this.#authStore.activeHousehold;
  readonly isSaving = this.#authStore.isUpdatingProfile;

  readonly model = signal<ProfileFormModel>(modelFromUser(this.#authStore.user()));

  readonly profileForm = form(this.model, schemaPath => {
    const minMessage = translateSignal('ERRORS.MIN');
    const maxMessage = translateSignal('ERRORS.MAX');
    const integerMessage = translateSignal('ERRORS.INTEGER');

    required(schemaPath.displayName, { message: translateSignal('ERRORS.DISPLAY_NAME_REQUIRED') });
    maxLength(schemaPath.displayName, 80, { message: translateSignal('ERRORS.DISPLAY_NAME_MAXLENGTH') });
    required(schemaPath.initials, { message: translateSignal('ERRORS.INITIALS_REQUIRED') });
    maxLength(schemaPath.initials, 4, { message: translateSignal('ERRORS.INITIALS_MAXLENGTH') });
    min(schemaPath.dailyKcalGoal, 0, { message: minMessage });
    max(schemaPath.dailyKcalGoal, 20000, { message: maxMessage });
    validate(schemaPath.dailyKcalGoal, ({ value }) => {
      const current = value();
      if (current !== null && !Number.isInteger(current)) {
        return { kind: 'integer', message: integerMessage() };
      }
      return null;
    });
    min(schemaPath.dailyProteinGoal, 0, { message: minMessage });
    max(schemaPath.dailyProteinGoal, 2000, { message: maxMessage });
    min(schemaPath.dailyCarbsGoal, 0, { message: minMessage });
    max(schemaPath.dailyCarbsGoal, 2000, { message: maxMessage });
    min(schemaPath.dailyFatGoal, 0, { message: minMessage });
    max(schemaPath.dailyFatGoal, 2000, { message: maxMessage });
  });

  readonly isDirty = computed(() => {
    const current = this.model();
    const saved = modelFromUser(this.#authStore.user());
    return (
      current.displayName.trim() !== saved.displayName ||
      current.initials.trim() !== saved.initials ||
      current.language !== saved.language ||
      current.unitSystem !== saved.unitSystem ||
      normalizeGoalValue(current.dailyKcalGoal) !== saved.dailyKcalGoal ||
      normalizeGoalValue(current.dailyProteinGoal) !== saved.dailyProteinGoal ||
      normalizeGoalValue(current.dailyCarbsGoal) !== saved.dailyCarbsGoal ||
      normalizeGoalValue(current.dailyFatGoal) !== saved.dailyFatGoal
    );
  });

  protected readonly homeIcon = HomeIcon;
  protected readonly logoutIcon = LogOutIcon;

  protected readonly themeOptions: readonly AppearanceThemeOption[] = [
    { value: 'light', labelKey: marker('THEME.LIGHT'), icon: SunIcon },
    { value: 'dark', labelKey: marker('THEME.DARK'), icon: MoonIcon },
    { value: 'system', labelKey: marker('THEME.SYSTEM'), icon: MonitorSmartphoneIcon },
  ];

  constructor() {
    effect(() => {
      const currentUser = this.#authStore.user();
      if (currentUser && !this.isSaving()) {
        untracked(() => {
          if (!this.isDirty()) {
            this.model.set(modelFromUser(currentUser));
          }
        });
      }
    });
  }

  setTheme(theme: Theme, event?: MouseEvent): void {
    this.themeService.setThemeWithAnimation(theme, event);
  }

  toggleAppMode(): void {
    if (this.isSaving()) {
      return;
    }
    this.#authStore.toggleAppMode();
  }

  save(): void {
    if (!this.isDirty() || this.isSaving() || this.profileForm().invalid()) {
      return;
    }

    const current = this.model();
    const dto: UpdateUserPreferencesInput = {
      displayName: current.displayName.trim(),
      initials: current.initials.trim(),
      language: current.language,
      unitSystem: current.unitSystem,
      ...(this.isMacroMode()
        ? {
            dailyKcalGoal: normalizeGoalValue(current.dailyKcalGoal),
            dailyProteinGoal: normalizeGoalValue(current.dailyProteinGoal),
            dailyCarbsGoal: normalizeGoalValue(current.dailyCarbsGoal),
            dailyFatGoal: normalizeGoalValue(current.dailyFatGoal),
          }
        : {}),
    };

    this.#authStore.updatePreferences({
      dto,
      onSuccess: () => {
        this.#toast.success(this.#transloco.translate('PROFILE.SAVE_SUCCESS'));
      },
      onError: () => {
        this.#toast.error(this.#transloco.translate('ERRORS.UPDATE_FAILED'));
      },
    });
  }

  logout(): void {
    this.#authStore.logout();
  }
}
