import { Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import type { RecipeResponse } from '@kajet/shared-contracts';
import { ZenIcon } from '@ui/icon';
import { ExternalLinkIcon, FileTextIcon, GlobeIcon, HeartIcon, LockIcon } from '@ui/icon/icons';

import { RecipeSourceAuthor } from '../recipe-source-author/recipe-source-author';

@Component({
  selector: 'app-recipe-attribution-card',
  imports: [TranslocoPipe, ZenIcon, RecipeSourceAuthor],
  templateUrl: './recipe-attribution-card.html',
  styleUrl: './recipe-attribution-card.scss',
})
export class RecipeAttributionCard {
  readonly recipe = input.required<RecipeResponse>();

  protected readonly isImported = computed(() => this.recipe().sourceType === 'imported');
  protected readonly sourceUrl = computed(() => this.recipe().sourceUrl);
  protected readonly sourceDisplayName = computed(() => this.#formatSourceDomain(this.sourceUrl()));
  protected readonly sourceAuthor = computed(() => this.recipe().sourceAuthor);
  protected readonly sourceAuthorUrl = computed(() => this.recipe().sourceAuthorUrl);
  protected readonly sourceIcon = computed(() => (this.sourceUrl() ? GlobeIcon : FileTextIcon));

  protected readonly externalLinkIcon = ExternalLinkIcon;
  protected readonly heartIcon = HeartIcon;
  protected readonly lockIcon = LockIcon;

  #formatSourceDomain(url: string | null): string | null {
    if (!url) return null;
    try {
      const hostname = new URL(url).hostname.replace(/^www\./, '');
      return hostname || url;
    } catch {
      return url;
    }
  }
}
