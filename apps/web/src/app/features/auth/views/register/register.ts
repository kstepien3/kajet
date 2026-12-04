import { Component, computed, inject, signal } from '@angular/core';
import { email, form, FormField, FormRoot, maxLength, minLength, required } from '@angular/forms/signals';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { translateSignal, TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import type { Language, UnitSystem } from '@kajet/shared-contracts';
import { KajetBrandLogo } from '@shared/components/brand-logo';
import { ZenFocus } from '@shared/layouts/focus';
import { ZenAlert } from '@ui/alert';
import { ZenButton } from '@ui/button';
import { ZenCard } from '@ui/card';
import { ZenInput } from '@ui/input';
import { ZenSelect } from '@ui/select';

import { AuthStore, RETURN_URL } from '@/core/auth';
import { AppLanguage, isAppLanguage } from '@/core/translations';

import { AuthPaths } from '../../auth.paths';

interface RegisterModel {
  displayName: string;
  email: string;
  password: string;
  language: Language;
  unitSystem: UnitSystem;
}

@Component({
  selector: 'app-register',
  imports: [
    ZenFocus,
    ZenCard,
    KajetBrandLogo,
    ZenAlert,
    ZenInput,
    ZenSelect,
    ZenButton,
    TranslocoPipe,
    FormRoot,
    FormField,
    RouterLink,
  ],
  templateUrl: './register.html',
  styleUrl: './register.scss',
})
export default class RegisterView {
  readonly model = signal<RegisterModel>({
    displayName: '',
    email: '',
    password: '',
    language: AppLanguage.EN,
    unitSystem: 'metric',
  });

  readonly form = form(this.model, schemaPath => {
    required(schemaPath.displayName, { message: translateSignal('ERRORS.DISPLAY_NAME_REQUIRED') });
    maxLength(schemaPath.displayName, 80, { message: translateSignal('ERRORS.DISPLAY_NAME_MAXLENGTH') });
    required(schemaPath.email, { message: translateSignal('ERRORS.EMAIL_REQUIRED') });
    email(schemaPath.email, { message: translateSignal('ERRORS.EMAIL_INVALID') });
    required(schemaPath.password, { message: translateSignal('ERRORS.PASSWORD_REQUIRED') });
    minLength(schemaPath.password, 8, { message: translateSignal('ERRORS.PASSWORD_MINLENGTH') });
  });

  readonly isLoading = computed(() => this.#authStore.isLoading());
  readonly authError = computed(() => this.#authStore.error());
  readonly loginUrl = `/${AuthPaths.LOGIN}`;
  protected readonly appLanguage = AppLanguage;

  readonly #authStore = inject(AuthStore);
  readonly #route = inject(ActivatedRoute);
  readonly #transloco = inject(TranslocoService);
  readonly #redirectUrl = this.#route.snapshot.queryParamMap.get(RETURN_URL) ?? undefined;

  constructor() {
    const activeLang = this.#transloco.getActiveLang();
    this.model.update(current => ({
      ...current,
      language: isAppLanguage(activeLang) ? activeLang : AppLanguage.EN,
    }));
    this.#authStore.clearError();
  }

  register(): void {
    if (this.isLoading() || this.form().invalid()) return;

    this.#authStore.register({
      data: this.model(),
      redirectUrl: this.#redirectUrl,
    });
  }
}
