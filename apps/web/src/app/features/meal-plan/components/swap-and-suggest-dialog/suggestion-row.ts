import { Component, input, output } from '@angular/core';
import { RecipePhoto } from '@shared/components';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { ClockIcon } from '@ui/icon/icons';

import type { SuggestionRowModel } from './swap-and-suggest-dialog.types';

/**
 * One tappable candidate row of the SwapAndSuggestDialog lists (Slot Suggestion, Swap, and
 * Lighter Swap). Purely presentational: the dialog pre-formats every string and applies the
 * Parents Test (Simple Mode receives `null` kcal/savings text).
 */
@Component({
  selector: 'app-suggestion-row',
  imports: [RecipePhoto, ZenButton, ZenIcon],
  templateUrl: './suggestion-row.html',
  styleUrl: './suggestion-row.scss',
})
export class SuggestionRow {
  readonly row = input.required<SuggestionRowModel>();
  readonly picked = output<void>();

  protected readonly clockIcon = ClockIcon;
}
