import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { ZEN_DIALOG_REF, ZenDialogRef } from '@ui/dialog';
import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';

import { AuthStore, createMockUserProfile } from '@/core';

import { SUGGEST_DAY_PLAN_DATE, suggestDayResponse } from '../../testing/suggest-day-fixtures';
import { SuggestDayDialog } from './suggest-day-dialog';

describe('SuggestDayDialog totals goal line', () => {
  interface SetupOptions {
    readonly macroMode?: boolean;
    readonly dailyKcalGoal?: number;
    readonly dailyProteinGoal?: number | null;
    readonly dailyCarbsGoal?: number | null;
    readonly dailyFatGoal?: number | null;
  }

  async function setup(options: SetupOptions = {}) {
    const closeSpy = vi.fn();
    const dialogRef = new ZenDialogRef(new Promise<void>(() => undefined), closeSpy);

    await TestBed.configureTestingModule({
      imports: [SuggestDayDialog],
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: ZEN_DIALOG_REF, useValue: dialogRef }],
    }).compileComponents();

    const fixture = TestBed.createComponent(SuggestDayDialog);
    const httpTesting = TestBed.inject(HttpTestingController);

    fixture.componentRef.setInput('planDate', SUGGEST_DAY_PLAN_DATE);

    if (options.macroMode ?? true) {
      const authStore = TestBed.inject(AuthStore);
      const hydrated = firstValueFrom(authStore.hydrateSession());
      httpTesting.expectOne('/api/auth/me').flush(
        createMockUserProfile({
          appMode: 'macro',
          dailyKcalGoal: options.dailyKcalGoal ?? null,
          dailyProteinGoal: options.dailyProteinGoal ?? null,
          dailyCarbsGoal: options.dailyCarbsGoal ?? null,
          dailyFatGoal: options.dailyFatGoal ?? null,
        })
      );
      await hydrated;
    }

    fixture.detectChanges();
    TestBed.tick();

    return { fixture, el: fixture.nativeElement as HTMLElement, httpTesting };
  }

  async function settle(fixture: ComponentFixture<SuggestDayDialog>): Promise<void> {
    TestBed.tick();
    fixture.detectChanges();
    await fixture.whenStable();
  }

  function goalText(el: HTMLElement): string | null {
    return el.querySelector('[data-testid="suggest-day-totals-goal"]')?.textContent ?? null;
  }

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('should hide the goal line while the preview is loading', async () => {
    const { el } = await setup({ dailyKcalGoal: 1850 });

    expect(el.querySelector('[data-testid="suggest-day-loading"]')).not.toBeNull();
    expect(goalText(el)).toBeNull();
  });

  it('should prefer the response kcal goal over the profile goal', async () => {
    const { fixture, el, httpTesting } = await setup({ dailyKcalGoal: 1850 });
    expectSuggestDayPost(httpTesting).flush(suggestDayResponse({ dailyKcalGoal: 2100 }));
    await settle(fixture);

    expect(goalText(el)).toBe('2,100 kcal');
    httpTesting.verify();
  });

  it('should append profile macro goals to the goal line when all three are set', async () => {
    const { fixture, el, httpTesting } = await setup({
      dailyKcalGoal: 2000,
      dailyProteinGoal: 120,
      dailyCarbsGoal: 200,
      dailyFatGoal: 65,
    });
    expectSuggestDayPost(httpTesting).flush(suggestDayResponse({ dailyKcalGoal: 2000 }));
    await settle(fixture);

    expect(goalText(el)).toBe('2,000 kcal · P 120g · F 65g · C 200g');
    httpTesting.verify();
  });

  it('should drop the macro segment when only some profile macro goals are set', async () => {
    const { fixture, el, httpTesting } = await setup({ dailyKcalGoal: 2000, dailyProteinGoal: 120 });
    expectSuggestDayPost(httpTesting).flush(suggestDayResponse({ dailyKcalGoal: 2000 }));
    await settle(fixture);

    expect(goalText(el)).toBe('2,000 kcal');
    httpTesting.verify();
  });

  it('should hide the goal line when the response carries a null kcal goal', async () => {
    const { fixture, el, httpTesting } = await setup({ dailyKcalGoal: 1850 });
    expectSuggestDayPost(httpTesting).flush(suggestDayResponse({ dailyKcalGoal: null }));
    await settle(fixture);

    expect(goalText(el)).toBeNull();
    httpTesting.verify();
  });

  it('should never show the goal line in Simple Mode even when the response carries a goal', async () => {
    const { fixture, el, httpTesting } = await setup({ macroMode: false });
    expectSuggestDayPost(httpTesting).flush(suggestDayResponse({ dailyKcalGoal: 1850 }));
    await settle(fixture);

    expect(goalText(el)).toBeNull();
    expect(el.querySelector('[data-testid="suggest-day-totals"]')).toBeNull();
    httpTesting.verify();
  });

  function expectSuggestDayPost(httpTesting: HttpTestingController) {
    return httpTesting.expectOne(req => req.method === 'POST' && req.url === '/api/meal-plans/suggestions/day');
  }
});
