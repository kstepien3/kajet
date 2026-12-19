import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { form, FormRoot, hidden } from '@angular/forms/signals';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  type UpdateUserPreferencesInput,
  UserPreferencesFieldsSchema,
  type UserProfile,
} from '@kajet/shared-contracts';
import { applyZodSchema } from '@shared/forms';
import { InitialsPipe } from '@shared/pipes';
import { ZenAvatar } from '@ui/avatar';
import { ZenBadge } from '@ui/badge';
import { ZenButton } from '@ui/button';
import { ZenCard } from '@ui/card';
import { ZenIcon } from '@ui/icon';
import { HomeIcon } from '@ui/icon/icons';
import { ZenPageHeader } from '@ui/page-header';
import { ZenSegmented, ZenSegmentedItem } from '@ui/segmented';
import { ZenSwitch } from '@ui/switch';
import { ZenToastService } from '@ui/toast';

import { AuthStore } from '@/core/auth';
import { type Theme, ThemeService } from '@/core/theme';
import { AppLanguage } from '@/core/translations';

import { ProfileIdentitySection } from './components/profile-identity-section/profile-identity-section';
import { ProfileMacroGoalsSection } from './components/profile-macro-goals-section/profile-macro-goals-section';
import { ProfilePreferencesSection } from './components/profile-preferences-section/profile-preferences-section';
import { ProfileQuickProductsSection } from './components/profile-quick-products-section/profile-quick-products-section';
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
    ZenSegmented,
    ZenSegmentedItem,
    ZenIcon,
    InitialsPipe,
    TranslocoPipe,
    FormRoot,
    ProfileIdentitySection,
    ProfilePreferencesSection,
    ProfileMacroGoalsSection,
    ProfileQuickProductsSection,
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
    // The schema builder runs synchronously during field initialization, so the
    // injection context is active for `withTranslatedSchema`'s `inject()`.
    applyZodSchema(schemaPath, UserPreferencesFieldsSchema);
    const isSimpleMode = (): boolean => !this.isMacroMode();
    hidden(schemaPath.dailyKcalGoal, { when: isSimpleMode });
    hidden(schemaPath.dailyProteinGoal, { when: isSimpleMode });
    hidden(schemaPath.dailyCarbsGoal, { when: isSimpleMode });
    hidden(schemaPath.dailyFatGoal, { when: isSimpleMode });
  });

  readonly isDirty = computed(() => {
    const current = this.model();
    const saved = this.#modelFromUser(this.#authStore.user());
    return this.#identityFieldsDirty(current, saved) || this.#macroGoalsDirty(current, saved);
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
    this.#authStore.toggleAppMode({
      onError: () => {
        this.#toast.error(this.#transloco.translate('ERRORS.UPDATE_FAILED'));
      },
    });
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

  #identityFieldsDirty(current: ProfileFormModel, saved: ProfileFormModel): boolean {
    return (
      current.displayName.trim() !== saved.displayName ||
      current.language !== saved.language ||
      current.unitSystem !== saved.unitSystem
    );
  }

  #macroGoalsDirty(current: ProfileFormModel, saved: ProfileFormModel): boolean {
    return (
      this.isMacroMode() &&
      (this.#normalizeGoalValue(current.dailyKcalGoal) !== saved.dailyKcalGoal ||
        this.#normalizeGoalValue(current.dailyProteinGoal) !== saved.dailyProteinGoal ||
        this.#normalizeGoalValue(current.dailyCarbsGoal) !== saved.dailyCarbsGoal ||
        this.#normalizeGoalValue(current.dailyFatGoal) !== saved.dailyFatGoal)
    );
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
