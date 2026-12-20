import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ZEN_DIALOG_REF, ZenDialogRef } from '@ui/dialog';
import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';

import { AuthStore, createMockUserProfile } from '@/core';
import { createMockRecipe } from '@/features/recipes/testing/mock-recipe';

import { CompoundMealBuilderDialogService } from '../../services/compound-meal-builder-dialog.service';
import { createMockMealPlanEntry } from '../../testing/mock-meal-plan-entry';
import { AddMealToSlotDialog } from './add-meal-to-slot-dialog';

describe('AddMealToSlotDialog', () => {
  const closeSpy = vi.fn();
  const openCreateSpy = vi.fn();

  async function setup() {
    const dialogRef = new ZenDialogRef(new Promise<void>(() => undefined), closeSpy);

    await TestBed.configureTestingModule({
      imports: [AddMealToSlotDialog],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ZEN_DIALOG_REF, useValue: dialogRef },
        { provide: CompoundMealBuilderDialogService, useValue: { openCreate: openCreateSpy } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(AddMealToSlotDialog);
    fixture.componentRef.setInput('planDate', '2026-12-14');
    fixture.componentRef.setInput('slot', 'lunch_dinner');
    const httpTesting = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    await fixture.whenStable();

    return { fixture, el: fixture.nativeElement as HTMLElement, httpTesting };
  }

  function click(el: HTMLElement, testId: string): void {
    const button = el.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`);
    expect(button).not.toBeNull();
    button?.click();
  }

  afterEach(() => {
    closeSpy.mockClear();
    openCreateSpy.mockClear();
    TestBed.resetTestingModule();
  });

  it('should list recipes on the default Recipes tab', async () => {
    const { fixture, el, httpTesting } = await setup();
    const recipe = createMockRecipe({ title: 'Shakshuka with Feta' });
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/recipes').flush([recipe]);
    await fixture.whenStable();

    expect(el.querySelector('[data-testid="add-meal-tab-recipes"]')?.getAttribute('data-active')).toBe('');
    expect(el.querySelectorAll('[data-testid="add-meal-recipe-row"]').length).toBe(1);
    expect(el.querySelector('[data-testid="add-meal-open-compound"]')).toBeNull();
    httpTesting.verify();
  });

  it('should hand the slot to the Compound Meal builder from the Compound tab', async () => {
    const { fixture, el, httpTesting } = await setup();
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/recipes').flush([]);
    await fixture.whenStable();

    click(el, 'add-meal-tab-compound');
    await fixture.whenStable();

    expect(el.querySelector('[data-testid="add-meal-tab-compound"]')?.getAttribute('data-active')).toBe('');
    expect(el.querySelector('[data-testid="add-meal-search"]')).toBeNull();
    click(el, 'add-meal-open-compound');

    expect(openCreateSpy).toHaveBeenCalledWith('2026-12-14', 'lunch_dinner');
    expect(closeSpy).toHaveBeenCalled();
    httpTesting.verify();
  });

  it('should render the active Recipes tab and add a recipe on tap', async () => {
    const { fixture, el, httpTesting } = await setup();
    const recipe = createMockRecipe({ title: 'Shakshuka with Feta', baseServings: 2 });
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/recipes').flush([recipe]);
    await fixture.whenStable();

    const tab = el.querySelector<HTMLButtonElement>('[data-testid="add-meal-tab-recipes"]');
    expect(tab).not.toBeNull();
    expect(tab?.getAttribute('aria-selected')).toBe('true');
    expect(tab?.classList.contains('is-active')).toBe(true);

    click(el, 'add-meal-recipe-row');
    const createReq = httpTesting.expectOne(req => req.method === 'POST' && req.url === '/api/meal-plans');
    expect(createReq.request.body).toMatchObject({
      planDate: '2026-12-14',
      slot: 'lunch_dinner',
      recipeId: recipe.id,
      cookPortions: 2,
      eatPortions: 1,
      eatUnit: 'portion',
    });
    createReq.flush(createMockMealPlanEntry({ recipeId: recipe.id }));

    expect(closeSpy).toHaveBeenCalled();
    httpTesting.verify();
  });

  it('should display cachedPerPortionMacros kcal in Macro Mode when no override is set', async () => {
    const { fixture, el, httpTesting } = await setup();
    const authStore = TestBed.inject(AuthStore);
    const hydratePromise = firstValueFrom(authStore.hydrateSession());
    httpTesting.expectOne('/api/auth/me').flush(createMockUserProfile({ appMode: 'macro' }));
    await hydratePromise;
    const recipe = createMockRecipe({
      title: 'Cached Macro Bowl',
      perPortionMacrosOverride: null,
      cachedPerPortionMacros: { kcal: 420, proteinG: 30, carbsG: 40, fatG: 12 },
    });
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/recipes').flush([recipe]);
    await fixture.whenStable();

    expect(el.querySelector('[data-testid="add-meal-recipe-row"]')?.textContent).toContain('420');
    httpTesting.verify();
  });
});
