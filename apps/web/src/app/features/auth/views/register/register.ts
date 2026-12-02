import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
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

import { AuthStore } from '@/core/auth';

import { AuthPaths } from '../../auth.paths';

interface RegisterModel {
  displayName: string;
  initials: string;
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
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class RegisterView {
  readonly #authStore = inject(AuthStore);
  readonly #route = inject(ActivatedRoute);
  readonly #transloco = inject(TranslocoService);
  readonly #redirectUrl = this.#route.snapshot.queryParamMap.get('returnUrl') ?? undefined;

  readonly model = signal<RegisterModel>({
    displayName: '',
    initials: '',
    email: '',
    password: '',
    language: this.#transloco.getActiveLang() === 'pl' ? 'pl' : 'en',
    unitSystem: 'metric',
  });

  readonly form = form(this.model, schemaPath => {
    required(schemaPath.displayName, { message: translateSignal('ERRORS.DISPLAY_NAME_REQUIRED') });
    maxLength(schemaPath.displayName, 80, { message: translateSignal('ERRORS.DISPLAY_NAME_MAXLENGTH') });
    maxLength(schemaPath.initials, 4, { message: translateSignal('ERRORS.INITIALS_MAXLENGTH') });
    required(schemaPath.email, { message: translateSignal('ERRORS.EMAIL_REQUIRED') });
    email(schemaPath.email, { message: translateSignal('ERRORS.EMAIL_INVALID') });
    required(schemaPath.password, { message: translateSignal('ERRORS.PASSWORD_REQUIRED') });
    minLength(schemaPath.password, 8, { message: translateSignal('ERRORS.PASSWORD_MINLENGTH') });
  });

  readonly isLoading = this.#authStore.isLoading;
  readonly authError = this.#authStore.error;
  readonly loginUrl = `/${AuthPaths.LOGIN}`;

  constructor() {
    this.#authStore.clearError();
  }

  register(): void {
    if (this.isLoading() || this.form().invalid()) {
      return;
    }

    const raw = this.model();
    const trimmedInitials = raw.initials.trim();
    this.#authStore.register({
      data: {
        displayName: raw.displayName.trim(),
        ...(trimmedInitials.length > 0 ? { initials: trimmedInitials } : {}),
        email: raw.email.trim(),
        password: raw.password,
        language: raw.language,
        unitSystem: raw.unitSystem,
      },
      redirectUrl: this.#redirectUrl,
    });
  }
}
