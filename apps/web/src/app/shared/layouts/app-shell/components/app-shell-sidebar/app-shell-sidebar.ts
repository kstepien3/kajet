import { Component, input, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { KajetBrandLogo } from '@shared/components/brand-logo';
import { InitialsPipe } from '@shared/pipes';
import { ZenAvatar } from '@ui/avatar';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { FlameIcon, LogOutIcon, PlusIcon } from '@ui/icon/icons';
import { ZenSwitch } from '@ui/switch';

import type { ShellNavItem } from '../../app-shell';

@Component({
  selector: 'zen-app-shell-sidebar',
  templateUrl: './app-shell-sidebar.html',
  styleUrl: './app-shell-sidebar.scss',
  imports: [
    RouterLink,
    RouterLinkActive,
    TranslocoPipe,
    KajetBrandLogo,
    InitialsPipe,
    ZenAvatar,
    ZenButton,
    ZenIcon,
    ZenSwitch,
  ],
})
export class AppShellSidebar {
  readonly desktopNavItems = input.required<readonly ShellNavItem[]>();
  readonly profilePath = input.required<string>();
  readonly displayName = input<string>('');
  readonly householdName = input<string | null>(null);
  readonly isMacroMode = input<boolean>(false);
  readonly isUpdatingMode = input<boolean>(false);

  readonly addRecipe = output<void>();
  readonly toggleMode = output<void>();
  readonly signOut = output<void>();

  protected readonly plusIcon = PlusIcon;
  protected readonly logoutIcon = LogOutIcon;
  protected readonly flameIcon = FlameIcon;
}
