import { Component, computed, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { ZenIcon } from '@ui/icon';
import { FlameIcon } from '@ui/icon/icons';
import { ZenSwitch } from '@ui/switch';

@Component({
  selector: 'zen-macro-mode-toggle',
  imports: [TranslocoPipe, ZenIcon, ZenSwitch],
  templateUrl: './macro-mode-toggle.html',
  styleUrl: './macro-mode-toggle.scss',
})
export class MacroModeToggle {
  readonly isMacroMode = input<boolean>(false);
  readonly isUpdatingMode = input<boolean>(false);
  readonly caption = input<string | null>(null);
  readonly compact = input<boolean>(false);
  readonly testId = input('macro-mode-toggle');

  readonly toggleMode = output<void>();

  protected readonly flameIcon = FlameIcon;
  protected readonly switchId = computed(() => `${this.testId()}-switch`);
}
