import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { KajetBrandLogo } from '@shared/components/brand-logo';
import { ZenIcon } from '@ui/icon';
import { FlameIcon } from '@ui/icon/icons';
import { ZenSwitch } from '@ui/switch';

@Component({
  selector: 'zen-app-shell-mobile-topbar',
  templateUrl: './app-shell-mobile-topbar.html',
  styleUrl: './app-shell-mobile-topbar.scss',
  imports: [RouterLink, TranslocoPipe, KajetBrandLogo, ZenIcon, ZenSwitch],
})
export class AppShellMobileTopbar {
  readonly isMacroMode = input<boolean>(false);
  readonly isUpdatingMode = input<boolean>(false);

  readonly toggleMode = output<void>();

  protected readonly flameIcon = FlameIcon;
}
