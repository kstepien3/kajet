import { Component, input, output } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { ActiveCookingBanner } from './components/active-cooking-banner/active-cooking-banner';
import { AppShellBottomNav } from './components/app-shell-bottom-nav/app-shell-bottom-nav';
import { AppShellMobileTopbar } from './components/app-shell-mobile-topbar/app-shell-mobile-topbar';
import { AppShellSidebar } from './components/app-shell-sidebar/app-shell-sidebar';

export interface ShellNavItem {
  readonly key: string;
  readonly path?: string;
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
  imports: [RouterOutlet, ActiveCookingBanner, AppShellSidebar, AppShellMobileTopbar, AppShellBottomNav],
})
export class AppShell {
  readonly desktopNavItems = input.required<readonly ShellNavItem[]>();
  readonly mobileNavItems = input.required<readonly ShellNavItem[]>();
  readonly profilePath = input.required<string>();
  readonly displayName = input<string>('');
  readonly householdName = input<string | null>(null);
  readonly isMacroMode = input<boolean>(false);
  readonly isUpdatingMode = input<boolean>(false);

  readonly addRecipe = output<void>();
  readonly toggleMode = output<void>();
  readonly signOut = output<void>();
}
