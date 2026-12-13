import { TestBed } from '@angular/core/testing';

import { RecipeTagFilter } from './recipe-tag-filter';

describe('RecipeTagFilter', () => {
  async function setup(options?: {
    tags?: readonly string[];
    showIcon?: boolean;
    selectedTag?: string | null;
    testIdPrefix?: string;
    ariaLabel?: string | null;
  }) {
    await TestBed.configureTestingModule({
      imports: [RecipeTagFilter],
    }).compileComponents();

    const fixture = TestBed.createComponent(RecipeTagFilter);
    const component = fixture.componentInstance;

    if (options?.tags !== undefined) fixture.componentRef.setInput('tags', options.tags);
    if (options?.showIcon !== undefined) fixture.componentRef.setInput('showIcon', options.showIcon);
    if (options?.selectedTag !== undefined) fixture.componentRef.setInput('selectedTag', options.selectedTag);
    if (options?.testIdPrefix !== undefined) fixture.componentRef.setInput('testIdPrefix', options.testIdPrefix);
    if (options?.ariaLabel !== undefined) fixture.componentRef.setInput('ariaLabel', options.ariaLabel);

    await fixture.whenStable();

    return {
      fixture,
      component,
      el: fixture.nativeElement as HTMLElement,
    };
  }

  it('should toggle selectedTag and switch zen-chip variants on click', async () => {
    const { fixture, component, el } = await setup({
      tags: ['#quick', '#dessert'],
      showIcon: true,
      selectedTag: null,
      testIdPrefix: 'recipes-tag-filter-',
      ariaLabel: 'Filter by tag',
    });

    expect(el.querySelector('.recipe-tag-filter-icon zen-icon')).not.toBeNull();
    expect(el.querySelector('zen-chip-group')).not.toBeNull();
    const quickChip = el.querySelector<HTMLButtonElement>('[data-testid="recipes-tag-filter-#quick"]');
    const dessertChip = el.querySelector<HTMLButtonElement>('[data-testid="recipes-tag-filter-#dessert"]');

    expect(quickChip?.getAttribute('data-variant')).toBe('outline');
    expect(quickChip?.getAttribute('data-color')).toBe('success');
    expect(quickChip?.hasAttribute('data-selected')).toBe(false);

    quickChip?.click();
    await fixture.whenStable();

    expect(component.selectedTag()).toBe('#quick');
    expect(quickChip?.getAttribute('data-variant')).toBe('solid');
    expect(quickChip?.getAttribute('data-color')).toBe('success');
    expect(quickChip?.hasAttribute('data-selected')).toBe(true);
    expect(dessertChip?.getAttribute('data-variant')).toBe('outline');

    quickChip?.click();
    await fixture.whenStable();

    expect(component.selectedTag()).toBeNull();
    expect(quickChip?.getAttribute('data-variant')).toBe('outline');
  });

  it('should hide host when tags list is empty', async () => {
    const { fixture, el } = await setup({ tags: ['#quick'], showIcon: true });

    expect(el.hasAttribute('hidden')).toBe(false);

    fixture.componentRef.setInput('tags', []);
    await fixture.whenStable();

    expect(el.hasAttribute('hidden')).toBe(true);
    expect(el.querySelector('.recipe-tag-filter-icon')).toBeNull();
  });
});
