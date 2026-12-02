import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { email, form, FormField, FormRoot, required } from '@angular/forms/signals';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { KajetBrandLogo } from '@shared/components/brand-logo';
import { ZenFocus } from '@shared/layouts/focus';
import { ZenAlert } from '@ui/alert';
import { ZenButton } from '@ui/button';
import { ZenCard } from '@ui/card';
import { ZenErrorPipe } from '@ui/form-control';
import { ZenInput } from '@ui/input';

import { AuthStore } from '@/core/auth';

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
    ZenErrorPipe,
    TranslocoPipe,
    FormRoot,
    FormField,
    RouterLink,
  ],
  templateUrl: './login.html',
  styleUrl: './login.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class LoginView {
  readonly #authStore = inject(AuthStore);
  readonly #route = inject(ActivatedRoute);
  readonly #redirectUrl = this.#route.snapshot.queryParamMap.get('returnUrl') ?? undefined;

  readonly model = signal({ email: '', password: '' });
  readonly form = form(this.model, schemaPath => {
    required(schemaPath.email);
    email(schemaPath.email);
    required(schemaPath.password);
  });

  readonly isLoading = this.#authStore.isLoading;
  readonly authError = this.#authStore.error;
  readonly registerUrl = `/${AuthPaths.REGISTER}`;

  constructor() {
    this.#authStore.clearError();
  }

  login(): void {
    if (this.isLoading() || this.form().invalid()) {
      return;
    }
    const { email: userEmail, password } = this.model();
    this.#authStore.login({
      credentials: { email: userEmail, password },
      redirectUrl: this.#redirectUrl,
    });
  }
}
