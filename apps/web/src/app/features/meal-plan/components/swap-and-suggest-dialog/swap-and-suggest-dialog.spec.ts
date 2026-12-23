import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { MealSlot, SlotSuggestionItem, SlotSuggestionResponse } from '@kajet/shared-contracts';
import { ZEN_DIALOG_REF, ZenDialogRef } from '@ui/dialog';
import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';

import { AuthStore, createMockUserProfile } from '@/core';
import { createMockRecipe } from '@/features/recipes/testing/mock-recipe';

import { createMockMealPlanEntry } from '../../testing/mock-meal-plan-entry';
import { click, type DialogFixture, rows } from '../../testing/swap-suggest-dialog-dom';
import { SwapAndSuggestDialog } from './swap-and-suggest-dialog';

describe('SwapAndSuggestDialog', () => {
  const closeSpy = vi.fn();

  interface SetupOptions {
    readonly mode: 'slot' | 'swap' | 'lighter';
    readonly planDate?: string;
    readonly slot?: MealSlot | null;
    readonly entryId?: string | null;
    readonly macroMode?: boolean;
  }

  async function setup(options: SetupOptions): Promise<DialogFixture> {
    const dialogRef = new ZenDialogRef(new Promise<void>(() => undefined), closeSpy);

    await TestBed.configureTestingModule({
      imports: [SwapAndSuggestDialog],
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: ZEN_DIALOG_REF, useValue: dialogRef }],
    }).compileComponents();

    const fixture = TestBed.createComponent(SwapAndSuggestDialog);
    const httpTesting = TestBed.inject(HttpTestingController);

    // Inputs land before any effect flush: `mode`/`planDate` are required inputs.
    fixture.componentRef.setInput('mode', options.mode);
    fixture.componentRef.setInput('planDate', options.planDate ?? '2026-12-14');
    fixture.componentRef.setInput('slot', options.slot ?? (options.mode === 'slot' ? 'lunch_dinner' : null));
    fixture.componentRef.setInput('entryId', options.entryId ?? null);

    if (options.macroMode) {
      const authStore = TestBed.inject(AuthStore);
      const hydrated = firstValueFrom(authStore.hydrateSession());
      httpTesting.expectOne('/api/auth/me').flush(createMockUserProfile({ appMode: 'macro' }));
      await hydrated;
    }

    fixture.detectChanges();
    TestBed.tick();

    return { fixture, el: fixture.nativeElement as HTMLElement, httpTesting };
  }

  /** Settles effects and rendering after an HTTP flush (zoneless + signals). */
  async function settle({ fixture }: DialogFixture): Promise<void> {
    TestBed.tick();
    fixture.detectChanges();
    await fixture.whenStable();
  }

  function slotItem(overrides: Partial<SlotSuggestionItem> = {}): SlotSuggestionItem {
    return {
      recipeId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      title: 'Oatmeal with berries',
      imageUrl: null,
      totalTimeMinutes: 12,
      baseServings: 2,
      matchesSlot: true,
      alreadyPlannedToday: false,
      recentlyPlannedDaysAgo: null,
      macrosPerPortion: { kcal: 320, proteinG: 10, carbsG: 58, fatG: 6 },
      ...overrides,
    };
  }

  function slotResponse(items: readonly SlotSuggestionItem[]): SlotSuggestionResponse {
    return { planDate: '2026-12-14', slot: 'lunch_dinner', usedFallback: false, items: [...items] };
  }

  function expectSuggestionsGet(httpTesting: HttpTestingController) {
    return httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/meal-plans/suggestions/slot');
  }

  afterEach(() => {
    closeSpy.mockClear();
    vi.useRealTimers();
    TestBed.resetTestingModule();
  });

  it('should render ranked suggestions with time, variety cues, and Macro-Mode kcal', async () => {
    const context = await setup({ mode: 'slot', macroMode: true });
    const { el, httpTesting } = context;
    const request = expectSuggestionsGet(httpTesting);
    expect(request.request.params.get('date')).toBe('2026-12-14');
    expect(request.request.params.get('slot')).toBe('lunch_dinner');
    expect(request.request.params.get('limit')).toBe('10');
    expect(request.request.params.get('seed')).toBe('0');
    request.flush(
      slotResponse([
        slotItem({ alreadyPlannedToday: true }),
        slotItem({
          recipeId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
          title: 'Shakshuka with Feta',
          recentlyPlannedDaysAgo: 2,
          macrosPerPortion: { kcal: 410, proteinG: 20, carbsG: 15, fatG: 28 },
        }),
      ])
    );
    await settle(context);

    expect(rows(el).length).toBe(2);
    expect(rows(el)[0]?.textContent).toContain('Oatmeal with berries');
    expect(rows(el)[0]?.textContent).toContain('12 min');
    expect(rows(el)[0]?.textContent).toContain('Already today');
    expect(rows(el)[0]?.textContent).toContain('320 kcal');
    expect(rows(el)[1]?.textContent).toContain('Shakshuka with Feta');
    expect(rows(el)[1]?.textContent).toContain('Planned 2 days ago');
    expect(rows(el)[1]?.textContent).toContain('410 kcal');
    httpTesting.verify();
  });

  it('should hide kcal values in Simple Mode while keeping rows pickable', async () => {
    const context = await setup({ mode: 'slot' });
    const { el, httpTesting } = context;
    expectSuggestionsGet(httpTesting).flush(slotResponse([slotItem()]));
    await settle(context);

    const rowText = rows(el)[0]?.textContent ?? '';
    expect(rowText).toContain('Oatmeal with berries');
    expect(rowText).not.toContain('320');
    expect(rowText).not.toContain('kcal');
    httpTesting.verify();
  });

  it('should increment the seed and re-fetch when Shuffle is tapped', async () => {
    const context = await setup({ mode: 'slot' });
    const { fixture, el, httpTesting } = context;
    expectSuggestionsGet(httpTesting).flush(slotResponse([slotItem({ title: 'First pick' })]));
    await settle(context);
    expect(rows(el)[0]?.textContent).toContain('First pick');

    click(el, 'swap-suggest-shuffle');
    await settle(context);
    const second = expectSuggestionsGet(httpTesting);
    expect(second.request.params.get('seed')).toBe('1');
    second.flush(slotResponse([slotItem({ title: 'Second pick' })]));
    await settle(context);

    expect(rows(el)[0]?.textContent).toContain('Second pick');
    expect(fixture).toBeDefined();
    httpTesting.verify();
  });

  it('should resolve the full recipe and add it to the slot on pick', async () => {
    const context = await setup({ mode: 'slot' });
    const { el, httpTesting } = context;
    expectSuggestionsGet(httpTesting).flush(
      slotResponse([slotItem({ recipeId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' })])
    );
    await settle(context);

    click(el, 'swap-suggest-row');
    const detail = httpTesting.expectOne('/api/recipes/cccccccc-cccc-4ccc-8ccc-cccccccccccc');
    detail.flush(
      createMockRecipe({ id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', title: 'Oatmeal with berries', baseServings: 2 })
    );
    await settle(context);

    const create = httpTesting.expectOne(req => req.method === 'POST' && req.url === '/api/meal-plans');
    expect(create.request.body).toMatchObject({
      planDate: '2026-12-14',
      slot: 'lunch_dinner',
      recipeId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      cookPortions: 2,
      eatPortions: 1,
      eatUnit: 'portion',
    });
    create.flush(createMockMealPlanEntry({ recipeId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' }));
    await settle(context);

    expect(closeSpy).toHaveBeenCalled();
    httpTesting.verify();
  });

  it('should keep the newest seed results when older Shuffle responses land late', async () => {
    const context = await setup({ mode: 'slot' });
    const { el, httpTesting } = context;

    const first = expectSuggestionsGet(httpTesting);
    expect(first.request.params.get('seed')).toBe('0');
    click(el, 'swap-suggest-shuffle');
    await settle(context);
    const second = expectSuggestionsGet(httpTesting);
    expect(second.request.params.get('seed')).toBe('1');
    click(el, 'swap-suggest-shuffle');
    await settle(context);
    const third = expectSuggestionsGet(httpTesting);
    expect(third.request.params.get('seed')).toBe('2');

    third.flush(slotResponse([slotItem({ title: 'Newest pick' })]));
    await settle(context);
    second.flush(slotResponse([slotItem({ title: 'Stale middle' })]));
    first.flush(slotResponse([slotItem({ title: 'Stale first' })]));
    await settle(context);

    expect(rows(el).length).toBe(1);
    expect(rows(el)[0]?.textContent).toContain('Newest pick');
    httpTesting.verify();
  });

  it('should show the empty state when no suggestions come back', async () => {
    const context = await setup({ mode: 'slot' });
    const { el, httpTesting } = context;
    expectSuggestionsGet(httpTesting).flush(slotResponse([]));
    await settle(context);

    expect(el.querySelector('[data-testid="swap-suggest-empty"]')?.textContent).toContain('No recipes found');
    httpTesting.verify();
  });
});
