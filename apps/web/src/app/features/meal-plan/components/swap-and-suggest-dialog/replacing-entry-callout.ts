import { Component, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { RecipePhoto } from '@shared/components';
import { ZenIcon } from '@ui/icon';
import { RefreshCwIcon } from '@ui/icon/icons';
import { ZenSelect } from '@ui/select';

import type { LighterTargetOption } from './swap-and-suggest-dialog.types';

/**
 * The warm 'Replacing (<slot>)' callout above the Swap and Lighter Swap candidate lists:
 * thumbnail, title, and (Macro Mode only) the current-kcal line. In `'lighter'` mode with
 * more than one qualifying recipe entry it also carries the target-meal `<select>`, so the
 * Member can retarget the swap without closing the dialog.
 */
@Component({
  selector: 'app-replacing-entry-callout',
  imports: [RecipePhoto, TranslocoPipe, ZenIcon, ZenSelect],
  templateUrl: './replacing-entry-callout.html',
  styleUrl: './replacing-entry-callout.scss',
})
export class ReplacingEntryCallout {
  /** Localized 'Replacing (<slot>)' label. */
  readonly label = input.required<string>();
  /** Localized title of the replaced meal. */
  readonly title = input.required<string>();
  readonly imageUrl = input<string | null>(null);
  /** Localized 'Currently: X kcal…' line; `null` in Simple Mode hides it. */
  readonly kcalLine = input<string | null>(null);
  readonly targets = input<readonly LighterTargetOption[]>([]);
  readonly selectedTargetId = input<string | null>(null);
  readonly targetChange = output<string>();

  protected readonly refreshIcon = RefreshCwIcon;

  protected onTargetChange(value: string | number): void {
    if (typeof value === 'string' && value !== '') this.targetChange.emit(value);
  }
}
