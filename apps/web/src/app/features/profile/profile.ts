import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { form, FormRoot, max, maxLength, min, required, validate } from '@angular/forms/signals';
import { translateSignal, TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { type UpdateUserPreferencesInput, type UserProfile } from '@kajet/shared-contracts';
import { InitialsPipe } from '@shared/pipes';
import { ZenAvatar } from '@ui/avatar';
import { ZenBadge } from '@ui/badge';
import { ZenButton } from '@ui/button';
import { ZenCard } from '@ui/card';
import { ZenIcon } from '@ui/icon';
import { HomeIcon } from '@ui/icon/icons';
import { ZenPageHeader } from '@ui/page-header';
import { ZenSwitch } from '@ui/switch';
import { ZenToastService } from '@ui/toast';

import { AuthStore } from '@/core/auth';
import { type Theme, ThemeService } from '@/core/theme';
import { AppLanguage } from '@/core/translations';

import { ProfileIdentitySection } from './components/profile-identity-section/profile-identity-section';
import { ProfileMacroGoalsSection } from './components/profile-macro-goals-section/profile-macro-goals-section';
import { ProfilePreferencesSection } from './components/profile-preferences-section/profile-preferences-section';
import { ProfileSessionCard } from './components/profile-session-card/profile-session-card';
import type { ProfileFormModel } from './profile.types';

@Component({
  selector: 'app-profile',
  templateUrl: './profile.html',
  styleUrl: './profile.scss',
  imports: [
    ZenPageHeader,
    ZenCard,
    ZenAvatar,
    ZenBadge,
    ZenSwitch,
    ZenButton,
    ZenIcon,
    InitialsPipe,
    TranslocoPipe,
    FormRoot,
    ProfileIdentitySection,
    ProfilePreferencesSection,
    ProfileMacroGoalsSection,
    ProfileSessionCard,
  ],
})
export default class ProfileView {
  readonly themeService = inject(ThemeService);

  readonly user = computed(() => this.#authStore.user());
  readonly displayName = computed(() => this.#authStore.displayName());
  readonly userEmail = computed(() => this.#authStore.userEmail());
  readonly isMacroMode = computed(() => this.#authStore.isMacroMode());
  readonly activeHousehold = computed(() => this.#authStore.activeHousehold());
  readonly isSaving = computed(() => this.#authStore.isUpdatingProfile());

  readonly model = signal<ProfileFormModel>(this.#modelFromUser(null));

  readonly profileForm = form(this.model, schemaPath => {
    const minZeroMessage = translateSignal('ERRORS.MIN', { min: 0 });
    const maxKcalMessage = translateSignal('ERRORS.MAX', { max: 20000 });
    const maxMacroMessage = translateSignal('ERRORS.MAX', { max: 2000 });
    const integerMessage = translateSignal('ERRORS.INTEGER');

    required(schemaPath.displayName, { message: translateSignal('ERRORS.DISPLAY_NAME_REQUIRED') });
    maxLength(schemaPath.displayName, 80, { message: translateSignal('ERRORS.DISPLAY_NAME_MAXLENGTH') });
    min(schemaPath.dailyKcalGoal, 0, { message: minZeroMessage });
    max(schemaPath.dailyKcalGoal, 20000, { message: maxKcalMessage });
    validate(schemaPath.dailyKcalGoal, ({ value }) => {
      const current = value();
      if (current !== null && !Number.isInteger(current)) return { kind: 'integer', message: integerMessage() };
      return null;
    });
    min(schemaPath.dailyProteinGoal, 0, { message: minZeroMessage });
    max(schemaPath.dailyProteinGoal, 2000, { message: maxMacroMessage });
    min(schemaPath.dailyCarbsGoal, 0, { message: minZeroMessage });
    max(schemaPath.dailyCarbsGoal, 2000, { message: maxMacroMessage });
    min(schemaPath.dailyFatGoal, 0, { message: minZeroMessage });
    max(schemaPath.dailyFatGoal, 2000, { message: maxMacroMessage });
  });

  readonly isDirty = computed(() => {
    const current = this.model();
    const saved = this.#modelFromUser(this.#authStore.user());
    return (
      current.displayName.trim() !== saved.displayName ||
      current.language !== saved.language ||
      current.unitSystem !== saved.unitSystem ||
      this.#normalizeGoalValue(current.dailyKcalGoal) !== saved.dailyKcalGoal ||
      this.#normalizeGoalValue(current.dailyProteinGoal) !== saved.dailyProteinGoal ||
      this.#normalizeGoalValue(current.dailyCarbsGoal) !== saved.dailyCarbsGoal ||
      this.#normalizeGoalValue(current.dailyFatGoal) !== saved.dailyFatGoal
    );
  });

  protected readonly homeIcon = HomeIcon;

  readonly #authStore = inject(AuthStore);
  readonly #transloco = inject(TranslocoService);
  readonly #toast = inject(ZenToastService);

  constructor() {
    this.model.set(this.#modelFromUser(this.#authStore.user()));

    effect(() => {
      const currentUser = this.#authStore.user();
      if (currentUser && !this.isSaving()) {
        untracked(() => {
          if (!this.isDirty()) this.model.set(this.#modelFromUser(currentUser));
        });
      }
    });
  }

  setTheme(theme: Theme, event?: MouseEvent): void {
    this.themeService.setThemeWithAnimation(theme, event);
  }

  toggleAppMode(): void {
    if (this.isSaving()) return;
    this.#authStore.toggleAppMode();
  }

  save(): void {
    if (!this.isDirty() || this.isSaving() || this.profileForm().invalid()) return;

    const current = this.model();
    const dto: UpdateUserPreferencesInput = {
      displayName: current.displayName.trim(),
      language: current.language,
      unitSystem: current.unitSystem,
      ...(this.isMacroMode()
        ? {
            dailyKcalGoal: this.#normalizeGoalValue(current.dailyKcalGoal),
            dailyProteinGoal: this.#normalizeGoalValue(current.dailyProteinGoal),
            dailyCarbsGoal: this.#normalizeGoalValue(current.dailyCarbsGoal),
            dailyFatGoal: this.#normalizeGoalValue(current.dailyFatGoal),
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

  #modelFromUser(user: UserProfile | null): ProfileFormModel {
    return {
      displayName: user?.displayName ?? '',
      language: user?.language ?? AppLanguage.EN,
      unitSystem: user?.unitSystem ?? 'metric',
      dailyKcalGoal: user?.dailyKcalGoal ?? null,
      dailyProteinGoal: user?.dailyProteinGoal ?? null,
      dailyCarbsGoal: user?.dailyCarbsGoal ?? null,
      dailyFatGoal: user?.dailyFatGoal ?? null,
    };
  }

  #normalizeGoalValue(value: number | string | null): number | null {
    if (value === null || value === '') return null;
    const numeric = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(numeric) ? numeric : null;
  }
}
