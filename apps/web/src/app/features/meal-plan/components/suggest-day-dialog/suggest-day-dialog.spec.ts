import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import type { MealSlot } from '@kajet/shared-contracts';
import { ZEN_DIALOG_REF, ZenDialogRef } from '@ui/dialog';
import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';

import { AuthStore, createMockUserProfile } from '@/core';

import { createMockMealPlanEntry } from '../../testing/mock-meal-plan-entry';
import {
  SUGGEST_DAY_PLAN_DATE,
  suggestDayFullPicks,
  suggestDayPick,
  suggestDayResponse,
} from '../../testing/suggest-day-fixtures';
import { SuggestDayDialog } from './suggest-day-dialog';

describe('SuggestDayDialog', () => {
  const PLAN_DATE = SUGGEST_DAY_PLAN_DATE;
  const ALL_SLOTS: readonly MealSlot[] = ['breakfast', 'lunch_dinner', 'supper', 'snack_other'];

  interface SuggestDayFixture {
    readonly fixture: ComponentFixture<SuggestDayDialog>;
    readonly el: HTMLElement;
    readonly httpTesting: HttpTestingController;
    readonly closeSpy: ReturnType<typeof vi.fn>;
  }

  interface SetupOptions {
    readonly macroMode?: boolean;
    readonly dailyKcalGoal?: number;
  }

  async function setup(options: SetupOptions = {}): Promise<SuggestDayFixture> {
    const closeSpy = vi.fn();
    const dialogRef = new ZenDialogRef(new Promise<void>(() => undefined), closeSpy);

    await TestBed.configureTestingModule({
      imports: [SuggestDayDialog],
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: ZEN_DIALOG_REF, useValue: dialogRef }],
    }).compileComponents();

    const fixture = TestBed.createComponent(SuggestDayDialog);
    const httpTesting = TestBed.inject(HttpTestingController);

    fixture.componentRef.setInput('planDate', PLAN_DATE);

    if (options.macroMode ?? true) {
      const authStore = TestBed.inject(AuthStore);
      const hydrated = firstValueFrom(authStore.hydrateSession());
      httpTesting
        .expectOne('/api/auth/me')
        .flush(createMockUserProfile({ appMode: 'macro', dailyKcalGoal: options.dailyKcalGoal ?? null }));
      await hydrated;
    }

    fixture.detectChanges();
    TestBed.tick();

    return { fixture, el: fixture.nativeElement as HTMLElement, httpTesting, closeSpy };
  }

  async function settle(fixture: ComponentFixture<SuggestDayDialog>): Promise<void> {
    TestBed.tick();
    fixture.detectChanges();
    await fixture.whenStable();
  }

  function click(el: HTMLElement, testId: string): void {
    const button = el.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`);
    if (!button) throw new Error(`No element with data-testid="${testId}"`);
    button.click();
  }

  function rows(el: HTMLElement): NodeListOf<Element> {
    return el.querySelectorAll('[data-testid="suggest-day-row"]');
  }

  function expectSuggestDayPost(httpTesting: HttpTestingController) {
    return httpTesting.expectOne(req => req.method === 'POST' && req.url === '/api/meal-plans/suggestions/day');
  }

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('should fetch the replace-mode preview on open and render rows with macros and totals', async () => {
    const { fixture, el, httpTesting } = await setup();

    const request = expectSuggestDayPost(httpTesting);
    expect(request.request.body).toEqual({ planDate: PLAN_DATE, mode: 'replace', seed: 0 });
    expect(el.querySelector('[data-testid="suggest-day-loading"]')).not.toBeNull();

    request.flush(suggestDayResponse());
    await settle(fixture);

    expect(el.querySelector('[data-testid="suggest-day-loading"]')).toBeNull();
    expect(rows(el).length).toBe(4);
    const firstRow = rows(el)[0]?.textContent ?? '';
    expect(firstRow).toContain('Breakfast');
    expect(firstRow).toContain('Oatmeal with berries');
    expect(firstRow).toContain('12 min');
    expect(firstRow).toContain('320 kcal · P 10g · C 58g · F 6g');
    const totals = el.querySelector('[data-testid="suggest-day-totals"]')?.textContent ?? '';
    expect(totals).toContain('Suggested day total');
    expect(totals).toContain('1,600 kcal (P 76g · C 187g · F 57g)');
    const apply = el.querySelector<HTMLButtonElement>('[data-testid="suggest-day-apply"]');
    expect(apply?.disabled).toBe(false);
    expect(apply?.textContent).toContain('Apply full day');
    httpTesting.verify();
  });

  it('should hide the mode toggle when no meal slots are occupied', async () => {
    const { fixture, el, httpTesting } = await setup();
    expectSuggestDayPost(httpTesting).flush(suggestDayResponse({ occupiedSlots: [] }));
    await settle(fixture);

    expect(el.querySelector('[data-testid="suggest-day-mode-toggle"]')).toBeNull();
    httpTesting.verify();
  });

  it('should re-fetch with the selected mode when switching to Fill empty slots only', async () => {
    const { fixture, el, httpTesting } = await setup();
    const occupiedPicks = suggestDayFullPicks().filter(item => item.slot !== 'breakfast');
    expectSuggestDayPost(httpTesting).flush(suggestDayResponse({ occupiedSlots: ['breakfast'], picks: occupiedPicks }));
    await settle(fixture);

    const toggle = el.querySelector('[data-testid="suggest-day-mode-toggle"]');
    expect(toggle).not.toBeNull();

    click(el, 'suggest-day-mode-fill');
    await settle(fixture);
    const refill = expectSuggestDayPost(httpTesting);
    expect(refill.request.body).toEqual({ planDate: PLAN_DATE, mode: 'fill_empty', seed: 0 });
    refill.flush(
      suggestDayResponse({
        mode: 'fill_empty',
        occupiedSlots: ['breakfast'],
        picks: occupiedPicks,
        totals: { kcal: 1280, proteinG: 66, carbsG: 129, fatG: 51 },
      })
    );
    await settle(fixture);

    expect(rows(el).length).toBe(3);
    expect(rows(el)[0]?.textContent).toContain('Dinner');
    expect(rows(el)[0]?.textContent).not.toContain('Oatmeal');
    httpTesting.verify();
  });

  it('should increment the seed and re-fetch when Shuffle is tapped', async () => {
    const { fixture, el, httpTesting } = await setup();
    expectSuggestDayPost(httpTesting).flush(suggestDayResponse({ picks: [suggestDayPick({ title: 'First pick' })] }));
    await settle(fixture);
    expect(rows(el)[0]?.textContent).toContain('First pick');

    click(el, 'suggest-day-shuffle');
    await settle(fixture);
    const second = expectSuggestDayPost(httpTesting);
    expect(second.request.body).toEqual({ planDate: PLAN_DATE, mode: 'replace', seed: 1 });
    second.flush(suggestDayResponse({ picks: [suggestDayPick({ title: 'Second pick' })] }));
    await settle(fixture);

    expect(rows(el).length).toBe(1);
    expect(rows(el)[0]?.textContent).toContain('Second pick');
    httpTesting.verify();
  });

  it('should keep the newest results when older Shuffle responses land late', async () => {
    const { fixture, el, httpTesting } = await setup();

    const first = expectSuggestDayPost(httpTesting);
    expect(first.request.body).toMatchObject({ seed: 0 });
    click(el, 'suggest-day-shuffle');
    await settle(fixture);
    const second = expectSuggestDayPost(httpTesting);
    expect(second.request.body).toMatchObject({ seed: 1 });
    click(el, 'suggest-day-shuffle');
    await settle(fixture);
    const third = expectSuggestDayPost(httpTesting);
    expect(third.request.body).toMatchObject({ seed: 2 });

    third.flush(suggestDayResponse({ picks: [suggestDayPick({ title: 'Newest pick' })] }));
    await settle(fixture);
    second.flush(suggestDayResponse({ picks: [suggestDayPick({ title: 'Stale middle' })] }));
    first.flush(suggestDayResponse({ picks: [suggestDayPick({ title: 'Stale first' })] }));
    await settle(fixture);

    expect(rows(el).length).toBe(1);
    expect(rows(el)[0]?.textContent).toContain('Newest pick');
    httpTesting.verify();
  });

  it('should show the all-filled note and disable Apply when Fill empty meets a full day', async () => {
    const { fixture, el, httpTesting } = await setup();
    expectSuggestDayPost(httpTesting).flush(suggestDayResponse({ occupiedSlots: [...ALL_SLOTS], mode: 'replace' }));
    await settle(fixture);

    click(el, 'suggest-day-mode-fill');
    await settle(fixture);
    const refill = expectSuggestDayPost(httpTesting);
    expect(refill.request.body).toMatchObject({ mode: 'fill_empty' });
    refill.flush(suggestDayResponse({ mode: 'fill_empty', occupiedSlots: [...ALL_SLOTS], picks: [] }));
    await settle(fixture);

    expect(el.querySelector('[data-testid="suggest-day-all-filled"]')?.textContent).toBeTruthy();
    expect(el.querySelector('[data-testid="suggest-day-empty"]')).toBeNull();
    const apply = el.querySelector<HTMLButtonElement>('[data-testid="suggest-day-apply"]');
    expect(apply?.disabled).toBe(true);
    httpTesting.verify();
  });

  it('should disable Apply and prompt to add Recipes when the preview has no picks', async () => {
    const { fixture, el, httpTesting } = await setup();
    expectSuggestDayPost(httpTesting).flush(suggestDayResponse({ picks: [] }));
    await settle(fixture);

    expect(el.querySelector('[data-testid="suggest-day-empty"]')?.textContent).toContain('No recipes to suggest yet');
    expect(el.querySelector('[data-testid="suggest-day-fetch-failed"]')).toBeNull();
    const apply = el.querySelector<HTMLButtonElement>('[data-testid="suggest-day-apply"]');
    expect(apply?.disabled).toBe(true);
    httpTesting.verify();
  });

  it('should show the fetch-failed note with Apply disabled when the preview request fails', async () => {
    const { fixture, el, httpTesting } = await setup();
    expectSuggestDayPost(httpTesting).flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });
    await settle(fixture);

    expect(el.querySelector('[data-testid="suggest-day-fetch-failed"]')?.textContent).toContain(
      'Could not load suggestions'
    );
    expect(el.querySelector('[data-testid="suggest-day-empty"]')).toBeNull();
    const apply = el.querySelector<HTMLButtonElement>('[data-testid="suggest-day-apply"]');
    expect(apply?.disabled).toBe(true);
    httpTesting.verify();
  });

  it('should retry cleanly after a failed preview when Shuffle succeeds', async () => {
    const { fixture, el, httpTesting } = await setup();
    expectSuggestDayPost(httpTesting).flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });
    await settle(fixture);

    click(el, 'suggest-day-shuffle');
    await settle(fixture);
    const retry = expectSuggestDayPost(httpTesting);
    expect(retry.request.body).toMatchObject({ seed: 1 });
    retry.flush(suggestDayResponse());
    await settle(fixture);

    expect(el.querySelector('[data-testid="suggest-day-fetch-failed"]')).toBeNull();
    expect(rows(el).length).toBe(4);
    const apply = el.querySelector<HTMLButtonElement>('[data-testid="suggest-day-apply"]');
    expect(apply?.disabled).toBe(false);
    httpTesting.verify();
  });

  it('should post exactly the previewed picks on Apply and close the dialog on success', async () => {
    const { fixture, el, httpTesting, closeSpy } = await setup();
    const previewed = suggestDayFullPicks();
    expectSuggestDayPost(httpTesting).flush(suggestDayResponse({ picks: previewed }));
    await settle(fixture);

    click(el, 'suggest-day-apply');
    const apply = httpTesting.expectOne('/api/meal-plans/suggestions/day/apply');
    expect(apply.request.method).toBe('POST');
    expect(apply.request.body).toEqual({
      planDate: PLAN_DATE,
      mode: 'replace',
      picks: previewed.map(item => ({ slot: item.slot, recipeId: item.recipeId })),
    });
    apply.flush([
      createMockMealPlanEntry({ id: 'f0000000-f000-4000-8000-000000000001', slot: 'breakfast' }),
      createMockMealPlanEntry({ id: 'f0000000-f000-4000-8000-000000000002', slot: 'lunch_dinner' }),
    ]);
    await settle(fixture);

    expect(closeSpy).toHaveBeenCalled();
    httpTesting.verify();
  });

  it('should keep the dialog open when Apply fails', async () => {
    const { fixture, el, httpTesting, closeSpy } = await setup();
    expectSuggestDayPost(httpTesting).flush(suggestDayResponse());
    await settle(fixture);

    click(el, 'suggest-day-apply');
    httpTesting
      .expectOne('/api/meal-plans/suggestions/day/apply')
      .flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });
    await settle(fixture);

    expect(closeSpy).not.toHaveBeenCalled();
    const apply = el.querySelector<HTMLButtonElement>('[data-testid="suggest-day-apply"]');
    expect(apply).not.toBeNull();
    expect(apply?.disabled).toBe(false);
    httpTesting.verify();
  });

  it('should ignore duplicate Apply clicks while an apply request is in flight', async () => {
    const { fixture, el, httpTesting, closeSpy } = await setup();
    expectSuggestDayPost(httpTesting).flush(suggestDayResponse());
    await settle(fixture);

    click(el, 'suggest-day-apply');
    await settle(fixture);
    const applyButton = el.querySelector<HTMLButtonElement>('[data-testid="suggest-day-apply"]');
    expect(applyButton?.disabled).toBe(true);
    click(el, 'suggest-day-apply');

    const applyReq = httpTesting.expectOne('/api/meal-plans/suggestions/day/apply');
    applyReq.flush([createMockMealPlanEntry({ id: 'f0000000-f000-4000-8000-000000000001', slot: 'breakfast' })]);
    await settle(fixture);

    expect(closeSpy).toHaveBeenCalledTimes(1);
    httpTesting.verify();
  });

  it('should render no kcal, macros, or summary bar in Simple Mode', async () => {
    const { fixture, el, httpTesting } = await setup({ macroMode: false });
    expectSuggestDayPost(httpTesting).flush(suggestDayResponse());
    await settle(fixture);

    expect(rows(el).length).toBe(4);
    expect(el.querySelector('[data-testid="suggest-day-totals"]')).toBeNull();
    expect(rows(el)[0]?.textContent).toContain('Oatmeal with berries');
    expect(rows(el)[0]?.textContent).not.toContain('320');
    expect(el.textContent).not.toContain('kcal');
    httpTesting.verify();
  });

  it('should fall back to the profile kcal goal for the subtitle while loading', async () => {
    const { el } = await setup({ dailyKcalGoal: 1850 });

    expect(el.querySelector('[data-testid="suggest-day-goal-subtitle"]')?.textContent).toBe(
      'Matched to your goal (1,850 kcal)'
    );
  });

  it('should prefer the response kcal goal for the subtitle once a preview arrives', async () => {
    const { fixture, el, httpTesting } = await setup({ dailyKcalGoal: 1850 });
    const request = expectSuggestDayPost(httpTesting);

    request.flush(suggestDayResponse({ dailyKcalGoal: 2100 }));
    await settle(fixture);

    expect(el.querySelector('[data-testid="suggest-day-goal-subtitle"]')?.textContent).toBe(
      'Matched to your goal (2,100 kcal)'
    );
    httpTesting.verify();
  });

  it('should hide the subtitle when the response carries a null kcal goal', async () => {
    const { fixture, el, httpTesting } = await setup({ dailyKcalGoal: 1850 });
    expectSuggestDayPost(httpTesting).flush(suggestDayResponse({ dailyKcalGoal: null }));
    await settle(fixture);

    expect(el.querySelector('[data-testid="suggest-day-goal-subtitle"]')).toBeNull();
    httpTesting.verify();
  });

  it('should never show the goal subtitle in Simple Mode even when the response carries a goal', async () => {
    const { fixture, el, httpTesting } = await setup({ macroMode: false });
    expectSuggestDayPost(httpTesting).flush(suggestDayResponse({ dailyKcalGoal: 1850 }));
    await settle(fixture);

    expect(el.querySelector('[data-testid="suggest-day-goal-subtitle"]')).toBeNull();
    httpTesting.verify();
  });

  it('should flag null-macro rows as Macros unavailable and mark the daily total partial in Macro Mode', async () => {
    const { fixture, el, httpTesting } = await setup();
    expectSuggestDayPost(httpTesting).flush(
      suggestDayResponse({
        picks: [suggestDayPick({ macros: null, title: 'Mystery bowl' }), suggestDayPick({ slot: 'lunch_dinner' })],
        missingMacroSlots: ['breakfast'],
      })
    );
    await settle(fixture);

    expect(rows(el)[0]?.textContent).toContain('Macros unavailable');
    expect(rows(el)[0]?.textContent).not.toContain('kcal');
    expect(rows(el)[1]?.textContent).toContain('320 kcal');
    expect(el.querySelector('[data-testid="suggest-day-totals-incomplete"]')?.textContent).toContain('Partial total');
    httpTesting.verify();
  });

  it('should hide the partial-total note when every pick has macros', async () => {
    const { fixture, el, httpTesting } = await setup();
    expectSuggestDayPost(httpTesting).flush(suggestDayResponse({ missingMacroSlots: [] }));
    await settle(fixture);

    expect(el.querySelector('[data-testid="suggest-day-totals-incomplete"]')).toBeNull();
    httpTesting.verify();
  });
});
