import { TestBed } from '@angular/core/testing';

import type { RecipeResponse } from '@kajet/shared-contracts';

import { createMockOriginalRecipe, createMockRecipe } from '../../testing/mock-recipe';
import { RecipeAttributionCard } from './recipe-attribution-card';

describe('RecipeAttributionCard', () => {
  async function setup(recipe: RecipeResponse) {
    await TestBed.configureTestingModule({
      imports: [RecipeAttributionCard],
    }).compileComponents();

    const fixture = TestBed.createComponent(RecipeAttributionCard);
    fixture.componentRef.setInput('recipe', recipe);
    await fixture.whenStable();

    return {
      fixture,
      el: fixture.nativeElement as HTMLElement,
    };
  }

  it('should render imported attribution with left icon tile, clean domain link, author, and private import pill', async () => {
    const { el } = await setup(createMockRecipe());

    expect(el.querySelector('[data-testid="recipe-attribution-imported"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="recipe-source-icon-tile"]')).not.toBeNull();

    const sourceLink = el.querySelector<HTMLAnchorElement>('[data-testid="recipe-source-url-link"]');
    expect(sourceLink?.getAttribute('href')).toBe('https://www.kwestiasmaku.com/przepis/szakszuka-z-feta');
    expect(sourceLink?.textContent?.trim()).toBe('kwestiasmaku.com');

    expect(el.querySelector('[data-testid="recipe-source-author-link"]')?.textContent?.trim()).toBe('Joanna Nowak');
    expect(el.querySelector('[data-testid="recipe-private-imported-pill"]')?.textContent?.trim()).toBe(
      'Private import'
    );
  });

  it('should render fallback label without link when imported recipe has no sourceUrl', async () => {
    const { el } = await setup(
      createMockRecipe({
        sourceUrl: null,
        sourceAuthor: 'Dietitian Anna',
        sourceAuthorUrl: null,
      })
    );

    expect(el.querySelector('[data-testid="recipe-source-icon-tile"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="recipe-source-url-link"]')).toBeNull();
    expect(el.querySelector('[data-testid="recipe-source-label"]')?.textContent?.trim()).toBe('Imported recipe');
    const authorRow = el.querySelector('.attribution-author');
    expect(authorRow?.textContent).toContain('Author:');
    expect(authorRow?.textContent).toContain('Dietitian Anna');
  });

  it('should render original recipe card with optional family author', async () => {
    const { fixture, el } = await setup(createMockOriginalRecipe());

    const original = el.querySelector('[data-testid="recipe-attribution-original"]');
    expect(original?.textContent).toContain('Own recipe');
    expect(original?.textContent).toContain('Recipe by: Grandma Halina');

    fixture.componentRef.setInput('recipe', createMockOriginalRecipe({ sourceAuthor: null }));
    await fixture.whenStable();

    expect(original?.textContent?.trim()).toBe('Own recipe');
  });
});
