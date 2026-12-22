import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type {
  LighterSwapCandidate,
  LighterSwapResponse,
  MealPlanEntryResponse,
  RecipeResponse,
} from '@kajet/shared-contracts';
import { ZEN_DIALOG_REF, ZenDialogRef } from '@ui/dialog';
import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';

import { AuthStore, createMockUserProfile } from '@/core';
import { createMockRecipe } from '@/features/recipes/testing/mock-recipe';

import { MealPlanStore } from '../../store/meal-plan.store';
import { createMockMealPlanEntry } from '../../testing/mock-meal-plan-entry';
import { click, type DialogFixture, rows } from '../../testing/swap-suggest-dialog-dom';
import { SwapAndSuggestDialog } from './swap-and-suggest-dialog';

describe('SwapAndSuggestDialog lighter mode', () => {
  const closeSpy = vi.fn();
  const E1_ID = 'e0000000-e000-4000-8000-000000000001';
  const E2_ID = 'e0000000-e000-4000-8000-000000000002';
  const E3_ID = 'e0000000-e000-4000-8000-000000000003';
  const E4_ID = 'e0000000-e000-4000-8000-000000000004';
  const TARGET_RECIPE_ID = 'cafe0000-cafe-4cafe-8cafe-cafe00000001';
  const E2_RECIPE_ID = 'cafe0000-cafe-4cafe-8cafe-cafe00000002';
  const LIGHT_RECIPE_ID = 'dead0000-dead-4dad-8dad-dead00000001';
  const MID_RECIPE_ID = 'dead0000-dead-4dad-8dad-dead00000002';

  const targetRecipe = createMockRecipe({
    id: TARGET_RECIPE_ID,
    title: 'Oatmeal Deluxe',
    defaultSlots: ['breakfast'],
    imageUrl: 'https://images.example.com/oatmeal.jpg',
    cachedPerPortionMacros: { kcal: 255, proteinG: 10, carbsG: 46, fatG: 5 },
    perPortionMacrosOverride: null,
  });
  const e2Recipe = createMockRecipe({
    id: E2_RECIPE_ID,
    title: 'Veggie Plate',
    defaultSlots: ['supper'],
    cachedPerPortionMacros: { kcal: 300, proteinG: 12, carbsG: 40, fatG: 12 },
    perPortionMacrosOverride: null,
  });
  const ownedRecipes = [targetRecipe, e2Recipe];

  // Deliberately unsorted in the response to prove the dialog sorts by calorie savings.
  const midCandidate: LighterSwapCandidate = {
    kind: 'recipe',
    recipeId: MID_RECIPE_ID,
    title: 'Moderate Bowl',
    imageUrl: null,
    totalTimeMinutes: 20,
    eatPortions: 1,
    eatUnit: 'portion',
    kcal: 460,
    proteinG: 18,
    carbsG: 60,
    fatG: 14,
    kcalSaved: 50,
    fitsDailyGoal: false,
  };
  const lightCandidate: LighterSwapCandidate = {
    kind: 'recipe',
    recipeId: LIGHT_RECIPE_ID,
    title: 'Light Berry Bowl',
    imageUrl: null,
    totalTimeMinutes: 15,
    eatPortions: 1,
    eatUnit: 'portion',
    kcal: 380,
    proteinG: 24,
    carbsG: 44,
    fatG: 10,
    kcalSaved: 130,
    fitsDailyGoal: true,
  };
  const selfCandidate: LighterSwapCandidate = {
    kind: 'self_reduction',
    recipeId: TARGET_RECIPE_ID,
    title: 'Oatmeal Deluxe',
    imageUrl: null,
    totalTimeMinutes: 12,
    eatPortions: 1,
    eatUnit: 'portion',
    kcal: 255,
    proteinG: 10,
    carbsG: 46,
    fatG: 5,
    kcalSaved: 255,
    fitsDailyGoal: true,
  };

  function lighterResponse(overrides: Partial<LighterSwapResponse> = {}): LighterSwapResponse {
    return {
      targetEntryId: E1_ID,
      targetSlot: 'lunch_dinner',
      targetRecipeId: TARGET_RECIPE_ID,
      targetTitle: 'Oatmeal Deluxe',
      currentKcal: 510,
      dailyKcal: 1900,
      dailyKcalGoal: 1850,
      overKcal: 50,
      candidates: [midCandidate, lightCandidate, selfCandidate],
      ...overrides,
    };
  }

  function dinnerEntry(): MealPlanEntryResponse {
    return createMockMealPlanEntry({
      id: E1_ID,
      planDate: '2026-12-14',
      slot: 'lunch_dinner',
      recipeId: TARGET_RECIPE_ID,
      entryKind: 'recipe',
      eatPortions: 2,
      computedMacros: { kcal: 510, proteinG: 30, carbsG: 45, fatG: 20 },
    });
  }

  function supperEntry(): MealPlanEntryResponse {
    return createMockMealPlanEntry({
      id: E2_ID,
      planDate: '2026-12-14',
      slot: 'supper',
      recipeId: E2_RECIPE_ID,
      entryKind: 'recipe',
      computedMacros: { kcal: 300, proteinG: 12, carbsG: 40, fatG: 12 },
    });
  }

  function eatingOutEntry(): MealPlanEntryResponse {
    return createMockMealPlanEntry({
      id: E3_ID,
      planDate: '2026-12-14',
      slot: 'snack_other',
      recipeId: 'cafe0000-cafe-4cafe-8cafe-cafe00000003',
      entryKind: 'recipe',
      eatingOut: true,
      computedMacros: { kcal: 400, proteinG: 15, carbsG: 50, fatG: 16 },
    });
  }

  function quickEntry(): MealPlanEntryResponse {
    return createMockMealPlanEntry({
      id: E4_ID,
      planDate: '2026-12-14',
      slot: 'snack_other',
      recipeId: null,
      entryKind: 'quick',
      customLabel: 'Protein bar',
      quickMacros: { kcal: 200, proteinG: 20, carbsG: 18, fatG: 7 },
      computedMacros: null,
    });
  }

  interface LighterSetupOptions {
    readonly macroMode?: boolean;
    readonly entries?: readonly MealPlanEntryResponse[];
    readonly recipes?: readonly RecipeResponse[];
    readonly response?: LighterSwapResponse;
  }

  /** Opens the dialog in lighter mode with the day, recipe pool, and swap response seeded. */
  async function setupLighter(options: LighterSetupOptions = {}): Promise<DialogFixture> {
    const dialogRef = new ZenDialogRef(new Promise<void>(() => undefined), closeSpy);

    await TestBed.configureTestingModule({
      imports: [SwapAndSuggestDialog],
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: ZEN_DIALOG_REF, useValue: dialogRef }],
    }).compileComponents();

    const fixture = TestBed.createComponent(SwapAndSuggestDialog);
    const httpTesting = TestBed.inject(HttpTestingController);

    fixture.componentRef.setInput('mode', 'lighter');
    fixture.componentRef.setInput('planDate', '2026-12-14');
    fixture.componentRef.setInput('entryId', E1_ID);

    if (options.macroMode ?? true) {
      const authStore = TestBed.inject(AuthStore);
      const hydrated = firstValueFrom(authStore.hydrateSession());
      httpTesting.expectOne('/api/auth/me').flush(createMockUserProfile({ appMode: 'macro' }));
      await hydrated;
    }

    fixture.detectChanges();
    TestBed.tick();

    TestBed.inject(MealPlanStore).loadWeek('2026-12-14');
    httpTesting
      .expectOne(req => req.method === 'GET' && req.url === '/api/meal-plans')
      .flush([...(options.entries ?? [dinnerEntry(), supperEntry(), eatingOutEntry(), quickEntry()])]);
    httpTesting
      .expectOne(req => req.method === 'GET' && req.url === '/api/recipes')
      .flush([...(options.recipes ?? ownedRecipes)]);
    expectLighterGet(httpTesting, E1_ID).flush(options.response ?? lighterResponse());
    TestBed.tick();
    fixture.detectChanges();
    await fixture.whenStable();

    return { fixture, el: fixture.nativeElement as HTMLElement, httpTesting };
  }

  function expectLighterGet(httpTesting: HttpTestingController, entryId: string) {
    return httpTesting.expectOne(
      req =>
        req.method === 'GET' &&
        req.url === '/api/meal-plans/suggestions/lighter' &&
        req.params.get('entryId') === entryId
    );
  }

  function selectTarget(el: HTMLElement, entryId: string): void {
    const select = el.querySelector<HTMLSelectElement>('[data-testid="swap-suggest-target-select"] select');
    expect(select).not.toBeNull();
    if (!select) return;
    select.value = entryId;
    select.dispatchEvent(new Event('change'));
  }

  afterEach(() => {
    closeSpy.mockClear();
    vi.useRealTimers();
    TestBed.resetTestingModule();
  });

  it('should show the target select with qualifying recipe entries only', async () => {
    const { el, httpTesting } = await setupLighter();

    const select = el.querySelector('[data-testid="swap-suggest-target-select"]');
    expect(select).not.toBeNull();
    const options = select?.querySelectorAll('option');
    expect(options?.length).toBe(2);
    expect(options?.[0]?.textContent).toContain('Dinner: Oatmeal Deluxe (510 kcal)');
    expect(options?.[1]?.textContent).toContain('Supper: Veggie Plate (300 kcal)');
    httpTesting.verify();
  });

  it('should hide the target select when only one entry qualifies', async () => {
    const { el, httpTesting } = await setupLighter({ entries: [dinnerEntry(), eatingOutEntry()] });

    expect(el.querySelector('[data-testid="swap-suggest-target-select"]')).toBeNull();
    expect(rows(el).length).toBe(3);
    httpTesting.verify();
  });

  it('should refetch candidates on retarget without closing the dialog', async () => {
    const context = await setupLighter();
    const { fixture, el, httpTesting } = context;

    selectTarget(el, E2_ID);
    TestBed.tick();
    expectLighterGet(httpTesting, E2_ID).flush(
      lighterResponse({
        targetEntryId: E2_ID,
        targetSlot: 'supper',
        targetRecipeId: E2_RECIPE_ID,
        targetTitle: 'Veggie Plate',
        currentKcal: 300,
        candidates: [lightCandidate],
      })
    );
    TestBed.tick();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(closeSpy).not.toHaveBeenCalled();
    expect(el.querySelector('[data-testid="swap-suggest-callout-title"]')?.textContent).toContain('Veggie Plate');
    expect(rows(el).length).toBe(1);
    httpTesting.verify();
  });

  it('should show the currently/need-to-cut line when overKcal is positive', async () => {
    const { el, httpTesting } = await setupLighter();

    expect(el.querySelector('[data-testid="swap-suggest-callout-kcal"]')?.textContent).toContain(
      'Currently: 510 kcal · need to cut at least 50 kcal'
    );
    httpTesting.verify();
  });

  it('should sort candidates by calorie savings and suffix the self-reduction', async () => {
    const { el, httpTesting } = await setupLighter();

    const titles = Array.from(rows(el)).map(row => row.textContent ?? '');
    expect(titles.length).toBe(3);
    expect(titles[0]).toContain('Oatmeal Deluxe');
    expect(titles[0]).toContain('(1 portion)');
    expect(titles[1]).toContain('Light Berry Bowl');
    expect(titles[2]).toContain('Moderate Bowl');
    httpTesting.verify();
  });

  it('should paint the savings badge sage only when the swap fits the daily goal', async () => {
    const { el, httpTesting } = await setupLighter();

    const badges = el.querySelectorAll('[data-testid="swap-suggest-savings"]');
    expect(badges.length).toBe(3);
    expect(badges[0]?.classList.contains('is-fits-goal')).toBe(true);
    expect(badges[1]?.classList.contains('is-fits-goal')).toBe(true);
    expect(badges[2]?.classList.contains('is-fits-goal')).toBe(false);
    expect(badges[0]?.textContent).toContain('−255 kcal');
    httpTesting.verify();
  });

  it('should hide all kcal values and badges in Simple Mode', async () => {
    const { el, httpTesting } = await setupLighter({ macroMode: false });

    expect(el.querySelector('[data-testid="swap-suggest-callout-kcal"]')).toBeNull();
    expect(el.querySelectorAll('[data-testid="swap-suggest-savings"]').length).toBe(0);
    expect(el.textContent).not.toContain('510');
    expect(el.textContent).not.toContain('kcal');
    const options = el.querySelectorAll('[data-testid="swap-suggest-target-select"] option');
    expect(options[0]?.textContent).toContain('Dinner: Oatmeal Deluxe');
    httpTesting.verify();
  });

  it('should show the Cookbook empty state when no lighter candidates exist', async () => {
    const { el, httpTesting } = await setupLighter({ response: lighterResponse({ candidates: [] }) });

    expect(el.querySelector('[data-testid="swap-suggest-empty"]')?.textContent).toContain('No lighter options yet');
    expect(el.querySelector('[data-testid="swap-suggest-callout"]')).not.toBeNull();
    httpTesting.verify();
  });

  it('should apply a self_reduction candidate as an immediate 1-portion eat reset', async () => {
    const context = await setupLighter();
    const { fixture, el, httpTesting } = context;

    click(el, 'swap-suggest-row');

    const patch = httpTesting.expectOne(req => req.method === 'PATCH' && req.url === `/api/meal-plans/${E1_ID}`);
    expect(patch.request.body).toEqual({ eatPortions: 1, eatUnit: 'portion' });
    patch.flush(createMockMealPlanEntry({ id: E1_ID, recipeId: TARGET_RECIPE_ID, eatPortions: 1, eatUnit: 'portion' }));
    TestBed.tick();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(closeSpy).toHaveBeenCalled();
    httpTesting.verify();
  });

  it('should cancel a pending stepper PATCH so the self-reduction reset lands alone', async () => {
    const context = await setupLighter();
    const { el, httpTesting } = context;

    vi.useFakeTimers();
    TestBed.inject(MealPlanStore).stepEatPortions(E1_ID, 1);
    click(el, 'swap-suggest-row');

    const patch = httpTesting.expectOne(req => req.method === 'PATCH' && req.url === `/api/meal-plans/${E1_ID}`);
    expect(patch.request.body).toEqual({ eatPortions: 1, eatUnit: 'portion' });
    patch.flush(createMockMealPlanEntry({ id: E1_ID, recipeId: TARGET_RECIPE_ID, eatPortions: 1, eatUnit: 'portion' }));

    vi.advanceTimersByTime(600);
    expect(httpTesting.match(() => true).length).toBe(0);
    vi.useRealTimers();
    httpTesting.verify();
  });

  it('should swap to a lighter recipe candidate on pick', async () => {
    const context = await setupLighter();
    const { el, httpTesting } = context;

    click(el, 'swap-suggest-row', 1);
    const patch = httpTesting.expectOne(req => req.method === 'PATCH' && req.url === `/api/meal-plans/${E1_ID}`);
    expect(patch.request.body).toMatchObject({
      recipeId: LIGHT_RECIPE_ID,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
    });
    expect(patch.request.body).not.toHaveProperty('cookPortions');
    patch.flush(
      createMockMealPlanEntry({
        id: E1_ID,
        recipeId: LIGHT_RECIPE_ID,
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
});
