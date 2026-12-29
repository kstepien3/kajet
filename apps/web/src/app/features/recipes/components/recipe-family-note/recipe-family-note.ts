import { Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { ZenIcon } from '@ui/icon';
import { StickyNoteIcon } from '@ui/icon/icons';

/**
 * The family-note card: the recipe's shared kitchen note rendered under the steps on the
 * recipe detail view. Renders nothing when the note is absent.
 */
@Component({
  selector: 'app-recipe-family-note',
  templateUrl: './recipe-family-note.html',
  styleUrl: './recipe-family-note.scss',
  imports: [TranslocoPipe, ZenIcon],
})
export class RecipeFamilyNote {
  readonly note = input.required<string | null>();

  protected readonly stickyNoteIcon = StickyNoteIcon;
}
