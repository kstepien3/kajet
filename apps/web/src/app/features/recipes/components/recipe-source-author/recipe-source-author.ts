import { Component, input } from '@angular/core';

import { ZenIcon } from '@ui/icon';
import { ExternalLinkIcon } from '@ui/icon/icons';

@Component({
  selector: 'app-recipe-source-author',
  imports: [ZenIcon],
  templateUrl: './recipe-source-author.html',
  styleUrl: './recipe-source-author.scss',
})
export class RecipeSourceAuthor {
  readonly author = input.required<string>();
  readonly authorUrl = input<string | null>(null);

  protected readonly externalLinkIcon = ExternalLinkIcon;
}
