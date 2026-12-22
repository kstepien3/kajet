import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import type { MealPlanEntryResponse } from '@kajet/shared-contracts';
import { ZEN_DIALOG_REF, ZenDialogRef } from '@ui/dialog';
import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';

import { AuthStore, createMockUserProfile } from '@/core';
import { createMockRecipe } from '@/features/recipes/testing/mock-recipe';

import { MealPlanStore } from '../../store/meal-plan.store';
import { createMockCompoundEntry, createMockMealPlanEntry } from '../../testing/mock-meal-plan-entry';
import { SwapAndSuggestDialog } from './swap-and-suggest-dialog';

describe('SwapAndSuggestDialog swap mode', () => {
  const closeSpy = vi.fn();
  const ENTRY_ID = '22222222-2222-4222-8222-222222222222';
  const CURRENT_RECIPE_ID = '11111111-1111-4111-8111-111111111111';
  const SLOT_MATCH_ID = '55555555-5555-4555-8555-555555555555';
  const COMPOUND_ENTRY_ID = '77777777-7777-4777-8777-777777777777';

  const currentRecipe = createMockRecipe({
    id: CURRENT_RECIPE_ID,
    title: 'Heavy Goulash',
    defaultSlots: ['lunch_dinner'],
    cachedPerPortionMacros: { kcal: 640, proteinG: 30, carbsG: 40, fatG: 35 },
    perPortionMacrosOverride: null,
  });
  const slotMatchRecipe = createMockRecipe({
    id: SLOT_MATCH_ID,
    title: 'Lentil Stew',
    defaultSlots: ['lunch_dinner', 'supper'],
    cachedPerPortionMacros: { kcal: 380, proteinG: 21, carbsG: 52, fatG: 8 },
    perPortionMacrosOverride: null,
  });
  const offSlotRecipe = createMockRecipe({
    id: '66666666-6666-4666-8666-666666666666',
    title: 'Fruit Salad',
    defaultSlots: ['snack_other'],
    cachedPerPortionMacros: { kcal: 150, proteinG: 2, carbsG: 36, fatG: 1 },
    perPortionMacrosOverride: null,
  });
  const ownedRecipes = [currentRecipe, slotMatchRecipe, offSlotRecipe];

  interface DialogFixture {
    readonly fixture: ComponentFixture<SwapAndSuggestDialog>;
    readonly el: HTMLElement;
    readonly httpTesting: HttpTestingController;
  }

  /** Opens the dialog in swap mode with the planner day and owned-recipe pool seeded. */
  async function setupSwap(
    entryId: string,
    entries: readonly MealPlanEntryResponse[],
    macroMode = true
  ): Promise<DialogFixture> {
    const dialogRef = new ZenDialogRef(new Promise<void>(() => undefined), closeSpy);

    await TestBed.configureTestingModule({
      imports: [SwapAndSuggestDialog],
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: ZEN_DIALOG_REF, useValue: dialogRef }],
    }).compileComponents();

    const fixture = TestBed.createComponent(SwapAndSuggestDialog);
    const httpTesting = TestBed.inject(HttpTestingController);

    fixture.componentRef.setInput('mode', 'swap');
    fixture.componentRef.setInput('planDate', '2026-12-14');
    fixture.componentRef.setInput('entryId', entryId);

    if (macroMode) {
      const authStore = TestBed.inject(AuthStore);
      const hydrated = firstValueFrom(authStore.hydrateSession());
      httpTesting.expectOne('/api/auth/me').flush(createMockUserProfile({ appMode: 'macro' }));
      await hydrated;
    }

    fixture.detectChanges();
    TestBed.tick();

    TestBed.inject(MealPlanStore).loadWeek('2026-12-14');
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/meal-plans').flush([...entries]);
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/recipes').flush([...ownedRecipes]);
    TestBed.tick();
    fixture.detectChanges();
    await fixture.whenStable();

    return { fixture, el: fixture.nativeElement as HTMLElement, httpTesting };
  }

  function rows(el: HTMLElement): NodeListOf<Element> {
    return el.querySelectorAll('[data-testid="swap-suggest-row"]');
  }

  function click(el: HTMLElement, testId: string, index = 0): void {
    const button = el.querySelectorAll<HTMLButtonElement>(`[data-testid="${testId}"]`)[index];
    expect(button).toBeDefined();
    button?.click();
  }

  function recipeEntry(): MealPlanEntryResponse {
    return createMockMealPlanEntry({
      id: ENTRY_ID,
      planDate: '2026-12-14',
      slot: 'lunch_dinner',
      recipeId: CURRENT_RECIPE_ID,
      entryKind: 'recipe',
      computedMacros: { kcal: 510, proteinG: 30, carbsG: 45, fatG: 20 },
    });
  }

  afterEach(() => {
    closeSpy.mockClear();
    vi.useRealTimers();
    TestBed.resetTestingModule();
  });

  it('should render the Replacing callout and slot-prioritized alternatives excluding the current recipe', async () => {
    const { el, httpTesting } = await setupSwap(ENTRY_ID, [recipeEntry()]);

    const callout = el.querySelector('[data-testid="swap-suggest-callout"]');
    expect(callout).not.toBeNull();
    expect(callout?.textContent).toContain('Replacing (Dinner)');
    expect(el.querySelector('[data-testid="swap-suggest-callout-title"]')?.textContent).toContain('Heavy Goulash');
    expect(el.querySelector('[data-testid="swap-suggest-callout-kcal"]')?.textContent).toContain('Currently: 510 kcal');

    const titles = Array.from(rows(el)).map(row => row.textContent ?? '');
    expect(titles.length).toBe(2);
    expect(titles[0]).toContain('Lentil Stew');
    expect(titles[1]).toContain('Fruit Salad');
    expect(titles.join('')).not.toContain('Heavy Goulash');
    expect(titles[0]).toContain('380 kcal');
    httpTesting.verify();
  });

  it('should not render the lighter retarget select in swap mode even with multiple qualifying entries', async () => {
    const secondEntry = createMockMealPlanEntry({
      id: '33333333-3333-4333-8333-333333333333',
      planDate: '2026-12-14',
      slot: 'supper',
      recipeId: SLOT_MATCH_ID,
      entryKind: 'recipe',
      computedMacros: { kcal: 300, proteinG: 20, carbsG: 30, fatG: 10 },
    });
    const { el, httpTesting } = await setupSwap(ENTRY_ID, [recipeEntry(), secondEntry]);

    expect(el.querySelector('[data-testid="swap-suggest-callout"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="swap-suggest-target-select"]')).toBeNull();
    httpTesting.verify();
  });

  it('should hide the current kcal line and row kcal in Simple Mode', async () => {
    const { el, httpTesting } = await setupSwap(ENTRY_ID, [recipeEntry()], false);

    expect(el.querySelector('[data-testid="swap-suggest-callout"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="swap-suggest-callout-kcal"]')).toBeNull();
    expect(el.textContent).not.toContain('510');
    for (const row of Array.from(rows(el))) {
      expect(row.textContent).not.toContain('kcal');
    }
    httpTesting.verify();
  });

  it('should swap the entry to the picked recipe on pick', async () => {
    const context = await setupSwap(ENTRY_ID, [recipeEntry()]);
    const { el, httpTesting } = context;

    click(el, 'swap-suggest-row');
    const patch = httpTesting.expectOne(req => req.method === 'PATCH' && req.url === `/api/meal-plans/${ENTRY_ID}`);
    expect(patch.request.body).toMatchObject({
      recipeId: SLOT_MATCH_ID,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
    });
    expect(patch.request.body).not.toHaveProperty('cookPortions');
    expect(patch.request.body).not.toHaveProperty('components');
    expect(patch.request.body).not.toHaveProperty('customLabel');
    patch.flush(
      createMockMealPlanEntry({
        id: ENTRY_ID,
        recipeId: SLOT_MATCH_ID,
        eatPortions: 1,
        eatUnit: 'portion',
        eatingOut: false,
      })
    );
    TestBed.tick();
    context.fixture.detectChanges();
    await context.fixture.whenStable();

    expect(closeSpy).toHaveBeenCalled();
    httpTesting.verify();
  });

  it('should keep every owned recipe as an alternative when swapping a Compound Meal', async () => {
    const compound = createMockCompoundEntry({ id: COMPOUND_ENTRY_ID, planDate: '2026-12-14', slot: 'lunch_dinner' });
    const { el, httpTesting } = await setupSwap(COMPOUND_ENTRY_ID, [compound]);

    expect(rows(el).length).toBe(3);
    expect(el.querySelector('[data-testid="swap-suggest-callout-title"]')?.textContent).toContain(
      'Beef goulash with sides'
    );
    httpTesting.verify();
  });
});
