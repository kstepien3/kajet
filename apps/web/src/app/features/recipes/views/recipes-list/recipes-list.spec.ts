import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import type { UserProfile } from '@kajet/shared-contracts';
import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';

import { AuthStore, createMockUserProfile } from '@/core';

import { createMockOriginalRecipe, createMockRecipe } from '../../testing/mock-recipe';
import RecipesListView from './recipes-list';

describe('RecipesListView', () => {
  const shakshuka = createMockRecipe({
    tags: ['#vegetarian', '#quick', '#test', '#custom'],
  });
  const applePie = createMockOriginalRecipe({
    defaultSlots: ['snack_other', 'supper', 'lunch_dinner', 'breakfast'],
  });

  async function setup(profileOverrides?: Partial<UserProfile>) {
    await TestBed.configureTestingModule({
      imports: [RecipesListView],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    const authStore = TestBed.inject(AuthStore);
    const httpTesting = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);
    const navigateByUrlSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const hydratePromise = firstValueFrom(authStore.hydrateSession());
    httpTesting.expectOne('/api/auth/me').flush(createMockUserProfile(profileOverrides));
    await hydratePromise;

    const fixture = TestBed.createComponent(RecipesListView);
    const listReq = httpTesting.expectOne('/api/recipes');
    listReq.flush([shakshuka, applePie]);
    await fixture.whenStable();

    return {
      fixture,
      el: fixture.nativeElement as HTMLElement,
      authStore,
      httpTesting,
      navigateByUrlSpy,
    };
  }

  it('should render cookbook cards with MealSlot badges, Private lock, equipment tooltips, and hide kcal in Simple Mode', async () => {
    const { el, httpTesting } = await setup({ appMode: 'simple' });

    expect(el.querySelector('h1')?.textContent?.trim()).toBe('Your Recipe Notebook');

    const cards = el.querySelectorAll('[data-testid="recipe-card"]');
    expect(cards.length).toBe(2);

    const firstCard = cards[0];
    expect(firstCard.textContent).toContain('Shakshuka with Feta');
    expect(firstCard.textContent).toContain('Breakfast');
    expect(firstCard.textContent).toContain('18 min');
    expect(firstCard.querySelector('[data-testid="recipe-card-private-badge"]')).not.toBeNull();
    expect(firstCard.querySelectorAll('[data-testid="equipment-icon"]').length).toBe(2);
    expect(firstCard.querySelector('[data-testid="macro-pill"]')).toBeNull();
    expect(firstCard.textContent).not.toContain('kcal');

    const cardTagBadges = firstCard.querySelectorAll('.recipe-card-tags zen-badge');
    expect(cardTagBadges.length).toBe(4);
    expect(cardTagBadges[0]?.textContent?.trim()).toBe('#vegetarian');
    expect(cardTagBadges[1]?.textContent?.trim()).toBe('#quick');
    expect(cardTagBadges[2]?.textContent?.trim()).toBe('#test');
    expect(cardTagBadges[3]?.textContent?.trim()).toBe('#custom');

    const secondCard = cards[1];
    expect(secondCard.querySelector('[data-testid="recipe-card-private-badge"]')).toBeNull();
    const secondCardSlots = secondCard.querySelectorAll('[data-testid="meal-slot-badge"]');
    expect(secondCardSlots.length).toBe(1);
    expect(secondCardSlots[0]?.getAttribute('data-slot')).toBe('all');
    expect(secondCardSlots[0]?.textContent?.trim()).toBe('Any meal');
    const fallbackImg = secondCard.querySelector<HTMLImageElement>('img[data-testid="recipe-photo-fallback"]');
    expect(fallbackImg?.getAttribute('src')).toBe('/images/recipe-placeholder.jpeg');
    httpTesting.verify();
  });

  it('should reveal kcal on recipe cards in Macro Mode', async () => {
    const { el, httpTesting } = await setup({ appMode: 'macro' });

    const macroPills = el.querySelectorAll('[data-testid="macro-pill"]');
    expect(macroPills.length).toBe(2);
    expect(macroPills[0]?.textContent?.trim()).toBe('390 kcal');
    expect(macroPills[1]?.textContent?.trim()).toBe('290 kcal');
    httpTesting.verify();
  });

  it('should filter by MealSlot, tag chip, and search query via GET /api/recipes and allow clearing filters', async () => {
    const { fixture, el, httpTesting } = await setup();

    const breakfastPill = el.querySelector<HTMLButtonElement>('[data-testid="recipes-slot-filter-breakfast"]');
    breakfastPill?.click();
    await fixture.whenStable();

    const slotReq = httpTesting.expectOne(req => req.url === '/api/recipes' && req.params.get('slot') === 'breakfast');
    slotReq.flush([shakshuka]);
    await fixture.whenStable();

    expect(el.querySelectorAll('[data-testid="recipe-card"]').length).toBe(1);

    const tagChip = el.querySelector<HTMLButtonElement>('[data-testid="recipes-tag-filter-#dessert"]');
    expect(tagChip?.hasAttribute('zen-chip')).toBe(true);
    expect(tagChip?.getAttribute('data-variant')).toBe('outline');
    expect(tagChip?.getAttribute('data-color')).toBe('success');
    tagChip?.click();
    await fixture.whenStable();
    expect(tagChip?.getAttribute('data-variant')).toBe('solid');
    expect(tagChip?.getAttribute('data-color')).toBe('success');

    const tagReq = httpTesting.expectOne(
      req =>
        req.url === '/api/recipes' && req.params.get('slot') === 'breakfast' && req.params.get('tag') === '#dessert'
    );
    tagReq.flush([]);
    await fixture.whenStable();

    expect(el.querySelector('[data-testid="recipes-empty-filtered"]')).not.toBeNull();

    const clearBtn = el.querySelector<HTMLButtonElement>('[data-testid="recipes-clear-filters"]');
    clearBtn?.click();
    await fixture.whenStable();

    const resetReq = httpTesting.expectOne(req => req.url === '/api/recipes' && req.params.keys().length === 0);
    resetReq.flush([shakshuka, applePie]);
    await fixture.whenStable();
    expect(tagChip?.getAttribute('data-variant')).toBe('outline');

    expect(el.querySelectorAll('[data-testid="recipe-card"]').length).toBe(2);

    const searchInput = el.querySelector<HTMLInputElement>('[data-testid="recipes-search-input"] input');
    expect(searchInput).not.toBeNull();
    if (searchInput) {
      searchInput.value = 'tomatoes';
      searchInput.dispatchEvent(new Event('input'));
    }
    await fixture.whenStable();

    const searchReq = httpTesting.expectOne(
      req => req.url === '/api/recipes' && req.params.get('search') === 'tomatoes'
    );
    searchReq.flush([shakshuka]);
    await fixture.whenStable();

    expect(el.querySelectorAll('[data-testid="recipe-card"]').length).toBe(1);
    httpTesting.verify();
  });
});
