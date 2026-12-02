import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { KajetBrandLogo } from '@shared/components/brand-logo';
import { ZenAvatar } from '@ui/avatar';
import { ZenBadge } from '@ui/badge';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { LogOutIcon, PlusIcon } from '@ui/icon/icons';
import { ZenSwitch } from '@ui/switch';

export interface ShellNavItem {
  readonly key: string;
  readonly path: string;
  readonly labelKey: string;
  readonly shortLabelKey: string;
  readonly icon: string;
  readonly isPrimaryAction?: boolean;
  readonly exact?: boolean;
}

@Component({
  selector: 'zen-app-shell',
  templateUrl: './app-shell.html',
  styleUrl: './app-shell.scss',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    TranslocoPipe,
    KajetBrandLogo,
    ZenAvatar,
    ZenBadge,
    ZenButton,
    ZenIcon,
    ZenSwitch,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppShell {
  readonly desktopNavItems = input.required<readonly ShellNavItem[]>();
  readonly mobileNavItems = input.required<readonly ShellNavItem[]>();
  readonly addRecipePath = input.required<string>();
  readonly profilePath = input.required<string>();
  readonly displayName = input<string>('');
  readonly initials = input<string>('');
  readonly householdName = input<string | null>(null);
  readonly isMacroMode = input<boolean>(false);
  readonly isUpdatingMode = input<boolean>(false);

  readonly toggleMode = output<void>();
  readonly signOut = output<void>();

  protected readonly plusIcon = PlusIcon;
  protected readonly logoutIcon = LogOutIcon;
}
