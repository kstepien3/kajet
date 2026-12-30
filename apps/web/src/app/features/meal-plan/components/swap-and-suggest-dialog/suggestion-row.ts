import { Component, input, output } from '@angular/core';

import { RecipePhoto } from '@shared/components';
import { ShortDurationPipe } from '@shared/pipes';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { ClockIcon } from '@ui/icon/icons';

import type { SuggestionRowModel } from './swap-and-suggest-dialog.types';

@Component({
  selector: 'app-suggestion-row',
  imports: [RecipePhoto, ShortDurationPipe, ZenButton, ZenIcon],
  templateUrl: './suggestion-row.html',
  styleUrl: './suggestion-row.scss',
})
export class SuggestionRow {
  readonly row = input.required<SuggestionRowModel>();
  readonly picked = output<void>();

  protected readonly clockIcon = ClockIcon;
}
