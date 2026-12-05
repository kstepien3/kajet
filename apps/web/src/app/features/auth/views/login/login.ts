import { Component, computed, inject, signal } from '@angular/core';
import { form, FormField, FormRoot } from '@angular/forms/signals';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { LoginSchema } from '@kajet/shared-contracts';
import { KajetBrandLogo } from '@shared/components/brand-logo';
import { applyZodSchema } from '@shared/forms';
import { ZenFocus } from '@shared/layouts/focus';
import { ZenAlert } from '@ui/alert';
import { ZenButton } from '@ui/button';
import { ZenCard } from '@ui/card';
import { ZenInput } from '@ui/input';

import { AuthStore, RETURN_URL } from '@/core/auth';

import { AuthPaths } from '../../auth.paths';

@Component({
  selector: 'app-login',
  imports: [
    ZenFocus,
    ZenCard,
    KajetBrandLogo,
    ZenAlert,
    ZenInput,
    ZenButton,
    TranslocoPipe,
    FormRoot,
    FormField,
    RouterLink,
  ],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export default class LoginView {
  readonly model = signal({ email: '', password: '' });
  readonly form = form(this.model, schemaPath => applyZodSchema(schemaPath, LoginSchema));

  readonly isLoading = computed(() => this.#authStore.isLoading());
  readonly authError = computed(() => this.#authStore.error());
  readonly registerUrl = `/${AuthPaths.REGISTER}`;

  readonly #authStore = inject(AuthStore);
  readonly #route = inject(ActivatedRoute);
  readonly #redirectUrl = this.#route.snapshot.queryParamMap.get(RETURN_URL) ?? undefined;

  constructor() {
    this.#authStore.clearError();
  }

  login(): void {
    if (this.isLoading() || this.form().invalid()) return;
    const { email: userEmail, password } = this.model();
    this.#authStore.login({
      credentials: { email: userEmail, password },
      redirectUrl: this.#redirectUrl,
    });
  }
}
