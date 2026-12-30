import { booleanAttribute, Component, computed, input, output } from '@angular/core';

import { ZenBadge } from '@ui/badge';
import { ZenChip } from '@ui/chip';

interface PreviewTagItem {
  readonly tag: string;
  readonly testId: string | null;
}

@Component({
  selector: 'app-recipe-tags',
  imports: [ZenBadge, ZenChip],
  templateUrl: './recipe-tags.html',
  styleUrl: './recipe-tags.scss',
  host: {
    '[hidden]': 'visibleTags().length === 0',
    '[attr.data-density]': 'density()',
  },
})
export class RecipeTags {
  readonly tags = input<readonly string[]>([]);
  readonly interactive = input(false, { transform: booleanAttribute });
  readonly maxTags = input<number | null>(null);
  readonly density = input<'default' | 'compact'>('default');
  readonly ariaLabel = input<string | null>(null);
  readonly testIdPrefix = input<string>('');

  readonly tagClick = output<string>();

  protected readonly visibleTags = computed<readonly PreviewTagItem[]>(() => {
    const limit = this.maxTags();
    const all = this.tags();
    const sliced = limit !== null && limit >= 0 ? all.slice(0, limit) : all;
    const prefix = this.testIdPrefix();
    return sliced.map(tag => ({
      tag,
      testId: prefix ? `${prefix}${tag}` : null,
    }));
  });
}
