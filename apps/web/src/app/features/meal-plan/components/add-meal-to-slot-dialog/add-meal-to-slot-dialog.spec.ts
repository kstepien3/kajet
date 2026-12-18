import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ZEN_DIALOG_DATA, ZEN_DIALOG_REF } from '@ui/dialog';
import { vi } from 'vitest';

import { createMockRecipe } from '@/features/recipes/testing/mock-recipe';

import { createMockMealPlanEntry } from '../../testing/mock-meal-plan-entry';
import { AddMealToSlotDialog } from './add-meal-to-slot-dialog';

describe('AddMealToSlotDialog', () => {
  const recipe = createMockRecipe({ title: 'Shakshuka with Feta', baseServings: 2 });

  async function setup() {
    const closeSpy = vi.fn();

    await TestBed.configureTestingModule({
      imports: [AddMealToSlotDialog],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ZEN_DIALOG_DATA, useValue: { planDate: '2026-12-14', slot: 'breakfast' } },
        { provide: ZEN_DIALOG_REF, useValue: { close: closeSpy } },
      ],
    }).compileComponents();

    const httpTesting = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AddMealToSlotDialog);
    fixture.detectChanges();

    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/recipes').flush([recipe]);
    await fixture.whenStable();

    return { fixture, el: fixture.nativeElement as HTMLElement, httpTesting, closeSpy };
  }

  it('should render the active Recipes tab and add a recipe on tap', async () => {
    const { el, httpTesting, closeSpy } = await setup();

    const tab = el.querySelector<HTMLButtonElement>('[data-testid="add-meal-tab-recipes"]');
    expect(tab).not.toBeNull();
    expect(tab?.getAttribute('aria-selected')).toBe('true');
    expect(tab?.classList.contains('is-active')).toBe(true);

    el.querySelector<HTMLButtonElement>('[data-testid="add-meal-recipe-row"]')?.click();
    const createReq = httpTesting.expectOne(req => req.method === 'POST' && req.url === '/api/meal-plans');
    expect(createReq.request.body).toMatchObject({
      planDate: '2026-12-14',
      slot: 'breakfast',
      recipeId: recipe.id,
      cookPortions: 2,
      eatPortions: 1,
      eatUnit: 'portion',
    });
    createReq.flush(createMockMealPlanEntry({ recipeId: recipe.id }));

    expect(closeSpy).toHaveBeenCalled();
    httpTesting.verify();
  });
});
