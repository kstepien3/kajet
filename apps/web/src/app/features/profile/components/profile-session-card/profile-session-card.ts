import { Component, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { ZenButton } from '@ui/button';
import { ZenCard } from '@ui/card';
import { ZenIcon } from '@ui/icon';
import { LogOutIcon } from '@ui/icon/icons';

@Component({
  selector: 'app-profile-session-card',
  templateUrl: './profile-session-card.html',
  styleUrl: './profile-session-card.scss',
  imports: [TranslocoPipe, ZenButton, ZenCard, ZenIcon],
})
export class ProfileSessionCard {
  readonly logout = output<void>();

  protected readonly logoutIcon = LogOutIcon;
}
