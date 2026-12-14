import { TestBed } from '@angular/core/testing';

import { RecipeTags } from './recipe-tags';

describe('RecipeTags', () => {
  async function setup(options?: {
    tags?: readonly string[];
    interactive?: boolean;
    maxTags?: number | null;
    testIdPrefix?: string;
    ariaLabel?: string | null;
  }) {
    await TestBed.configureTestingModule({
      imports: [RecipeTags],
    }).compileComponents();

    const fixture = TestBed.createComponent(RecipeTags);
    const component = fixture.componentInstance;

    if (options?.tags !== undefined) fixture.componentRef.setInput('tags', options.tags);
    if (options?.interactive !== undefined) fixture.componentRef.setInput('interactive', options.interactive);
    if (options?.maxTags !== undefined) fixture.componentRef.setInput('maxTags', options.maxTags);
    if (options?.testIdPrefix !== undefined) fixture.componentRef.setInput('testIdPrefix', options.testIdPrefix);
    if (options?.ariaLabel !== undefined) fixture.componentRef.setInput('ariaLabel', options.ariaLabel);

    await fixture.whenStable();

    return {
      fixture,
      component,
      el: fixture.nativeElement as HTMLElement,
    };
  }

  it('should render non-interactive zen-badge pills, respect maxTags, and hide when empty', async () => {
    const { fixture, el } = await setup({
      tags: ['#quick', '#vegetarian', '#family'],
      maxTags: 2,
    });

    const badges = el.querySelectorAll('zen-badge');
    expect(badges.length).toBe(2);
    expect(badges[0]?.getAttribute('data-color')).toBe('success');
    expect(badges[0]?.getAttribute('data-variant')).toBe('subtle');
    expect(badges[0]?.getAttribute('data-size')).toBe('sm');
    expect(badges[0]?.textContent?.trim()).toBe('#quick');
    expect(badges[1]?.textContent?.trim()).toBe('#vegetarian');
    expect(el.querySelectorAll('button[zen-chip]').length).toBe(0);
    expect(el.hasAttribute('hidden')).toBe(false);

    fixture.componentRef.setInput('tags', []);
    await fixture.whenStable();

    expect(el.hasAttribute('hidden')).toBe(true);
    expect(el.querySelectorAll('zen-badge').length).toBe(0);
  });

  it('should render filled zen-chip buttons and emit tagClick when interactive', async () => {
    const { fixture, component, el } = await setup({
      tags: ['#quick', '#dinner'],
      interactive: true,
      testIdPrefix: 'recipe-detail-tag-',
    });

    const emitted: string[] = [];
    const sub = component.tagClick.subscribe(tag => emitted.push(tag));

    const chips = el.querySelectorAll<HTMLButtonElement>('button[zen-chip]');
    expect(chips.length).toBe(2);
    expect(chips[0]?.getAttribute('data-variant')).toBe('filled');
    expect(chips[0]?.getAttribute('data-color')).toBe('success');
    expect(chips[0]?.getAttribute('data-size')).toBe('sm');
    expect(chips[0]?.getAttribute('data-testid')).toBe('recipe-detail-tag-#quick');

    chips[1]?.click();
    await fixture.whenStable();

    expect(emitted).toEqual(['#dinner']);
    sub.unsubscribe();
  });
});
