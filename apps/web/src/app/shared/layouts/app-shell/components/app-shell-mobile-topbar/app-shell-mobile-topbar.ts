import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { KajetBrandLogo } from '@shared/components/brand-logo';

import { ModeToggle } from '../mode-toggle/mode-toggle';

@Component({
  selector: 'zen-app-shell-mobile-topbar',
  templateUrl: './app-shell-mobile-topbar.html',
  styleUrl: './app-shell-mobile-topbar.scss',
  imports: [RouterLink, TranslocoPipe, KajetBrandLogo, ModeToggle],
})
export class AppShellMobileTopbar {
  readonly isMacroMode = input<boolean>(false);
  readonly isUpdatingMode = input<boolean>(false);

  readonly toggleMode = output<void>();
}
