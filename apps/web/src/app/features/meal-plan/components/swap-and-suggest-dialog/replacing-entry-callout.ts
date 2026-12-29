import { Component, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { RecipePhoto } from '@shared/components';
import { ZenIcon } from '@ui/icon';
import { RefreshCwIcon } from '@ui/icon/icons';
import { ZenSelect } from '@ui/select';

import type { LighterTargetOption } from './swap-and-suggest-dialog.types';

@Component({
  selector: 'app-replacing-entry-callout',
  imports: [RecipePhoto, TranslocoPipe, ZenIcon, ZenSelect],
  templateUrl: './replacing-entry-callout.html',
  styleUrl: './replacing-entry-callout.scss',
})
export class ReplacingEntryCallout {
  readonly label = input.required<string>();
  readonly title = input.required<string>();
  readonly imageUrl = input<string | null>(null);
  readonly kcalLine = input<string | null>(null);
  readonly targets = input<readonly LighterTargetOption[]>([]);
  readonly selectedTargetId = input<string | null>(null);
  readonly targetChange = output<string>();

  protected readonly refreshIcon = RefreshCwIcon;

  protected onTargetChange(value: string | number): void {
    if (typeof value === 'string' && value !== '') this.targetChange.emit(value);
  }
}
