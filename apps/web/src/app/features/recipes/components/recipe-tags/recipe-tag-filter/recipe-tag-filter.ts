import { booleanAttribute, Component, computed, input, model } from '@angular/core';
import { ZenChip } from '@ui/chip';
import { ZenIcon } from '@ui/icon';
import { TagIcon } from '@ui/icon/icons';

interface FilterTagItem {
  readonly tag: string;
  readonly active: boolean;
  readonly testId: string | null;
  readonly color: 'success' | 'neutral';
  readonly variant: 'filled' | 'outline';
}

@Component({
  selector: 'app-recipe-tag-filter',
  imports: [ZenChip, ZenIcon],
  templateUrl: './recipe-tag-filter.html',
  styleUrl: './recipe-tag-filter.scss',
  host: {
    '[hidden]': 'tags().length === 0',
  },
})
export class RecipeTagFilter {
  readonly tags = input<readonly string[]>([]);
  readonly selectedTag = model<string | null>(null);
  readonly showIcon = input(false, { transform: booleanAttribute });
  readonly ariaLabel = input<string | null>(null);
  readonly testIdPrefix = input<string>('recipes-tag-filter-');

  protected readonly tagIcon = TagIcon;

  protected readonly filterItems = computed<readonly FilterTagItem[]>(() => {
    const activeTag = this.selectedTag();
    const prefix = this.testIdPrefix();
    return this.tags().map(tag => {
      const active = activeTag === tag;
      return {
        tag,
        active,
        testId: prefix ? `${prefix}${tag}` : null,
        color: active ? 'success' : 'neutral',
        variant: active ? 'filled' : 'outline',
      };
    });
  });

  protected readonly showFilterIcon = computed(() => this.showIcon() && this.tags().length > 0);

  protected toggleTag(tag: string): void {
    this.selectedTag.set(this.selectedTag() === tag ? null : tag);
  }
}
