import { Component, computed, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import type { RecipeResponse } from '@kajet/shared-contracts';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { CopyIcon, ExternalLinkIcon, HeartIcon, LockIcon, ShareIcon } from '@ui/icon/icons';

import { RecipeSourceAuthor } from '../recipe-source-author/recipe-source-author';

@Component({
  selector: 'app-recipe-attribution-card',
  imports: [TranslocoPipe, ZenButton, ZenIcon, RecipeSourceAuthor],
  templateUrl: './recipe-attribution-card.html',
  styleUrl: './recipe-attribution-card.scss',
})
export class RecipeAttributionCard {
  readonly recipe = input.required<RecipeResponse>();

  readonly copyUrl = output<string>();
  readonly shareUrl = output<{ title: string; url: string }>();

  protected readonly isImported = computed(() => this.recipe().sourceType === 'imported');
  protected readonly sourceUrl = computed(() => this.recipe().sourceUrl);
  protected readonly sourceAuthor = computed(() => this.recipe().sourceAuthor);
  protected readonly sourceAuthorUrl = computed(() => this.recipe().sourceAuthorUrl);
  protected readonly hasSourceCopy = computed(() => Boolean(this.sourceUrl()) || Boolean(this.sourceAuthor()));

  protected readonly copyIcon = CopyIcon;
  protected readonly externalLinkIcon = ExternalLinkIcon;
  protected readonly heartIcon = HeartIcon;
  protected readonly lockIcon = LockIcon;
  protected readonly shareIcon = ShareIcon;
}
