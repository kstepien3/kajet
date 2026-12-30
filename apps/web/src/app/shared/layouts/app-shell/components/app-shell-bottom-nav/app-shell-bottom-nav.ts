import { Component, input, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';

import { ZenIcon } from '@ui/icon';

import type { ShellNavItem } from '../../app-shell';

@Component({
  selector: 'zen-app-shell-bottom-nav',
  templateUrl: './app-shell-bottom-nav.html',
  styleUrl: './app-shell-bottom-nav.scss',
  imports: [RouterLink, RouterLinkActive, TranslocoPipe, ZenIcon],
})
export class AppShellBottomNav {
  readonly mobileNavItems = input.required<readonly ShellNavItem[]>();

  readonly addRecipe = output<void>();
}
