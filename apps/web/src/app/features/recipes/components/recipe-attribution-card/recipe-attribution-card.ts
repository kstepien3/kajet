import { Component, computed, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import type { RecipeResponse } from '@kajet/shared-contracts';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { CopyIcon, ExternalLinkIcon, HeartIcon, LockIcon, ShareIcon } from '@ui/icon/icons';

import { SOURCE_PLATFORM_META } from '../../services/recipe-share.service';

@Component({
  selector: 'app-recipe-attribution-card',
  imports: [TranslocoPipe, ZenButton, ZenIcon],
  templateUrl: './recipe-attribution-card.html',
  styleUrl: './recipe-attribution-card.scss',
})
export class RecipeAttributionCard {
  readonly recipe = input.required<RecipeResponse>();

  readonly copyUrl = output<string>();
  readonly shareUrl = output<{ title: string; url: string }>();

  protected readonly platformMeta = computed(() => {
    const platform = this.recipe().sourcePlatform ?? 'other';
    return SOURCE_PLATFORM_META[platform];
  });

  protected readonly copyIcon = CopyIcon;
  protected readonly externalLinkIcon = ExternalLinkIcon;
  protected readonly heartIcon = HeartIcon;
  protected readonly lockIcon = LockIcon;
  protected readonly shareIcon = ShareIcon;
}
