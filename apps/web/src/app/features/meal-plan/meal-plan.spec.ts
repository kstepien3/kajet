import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';

import { AuthStore, createMockUserProfile } from '@/core';
import { createMockRecipe } from '@/features/recipes/testing/mock-recipe';
import { ShoppingListStore } from '@/features/shopping-list';
import type { UserProfile } from '@kajet/shared-contracts';

import MealPlanView from './meal-plan';
import { addDays, isoWeekStartString, toLocalDateString, weekDateStrings } from './models/meal-plan-date';
import { RepeatDayDialogService } from './services/repeat-day-dialog.service';
import { SuggestDayDialogService } from './services/suggest-day-dialog.service';
import { createMockMealPlanEntry } from './testing/mock-meal-plan-entry';

describe('MealPlanView', () => {
  const recipe = createMockRecipe({ title: 'Shakshuka with Feta' });
  const today = toLocalDateString(new Date());
  const lastWeek = toLocalDateString(addDays(new Date(), -7));
  const anotherDayInWeek = weekDateStrings(isoWeekStartString(today)).find(d => d !== today) ?? today;

  /** `queryDate` undefined omits `?date=` entirely; any string is passed through verbatim, including invalid ones. */
  async function setup(queryDate: string | undefined, profileOverrides?: Partial<UserProfile>) {
    await TestBed.configureTestingModule({
      imports: [MealPlanView],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'meal-plan', component: MealPlanView }]),
      ],
    }).compileComponents();

    const authStore = TestBed.inject(AuthStore);
    const httpTesting = TestBed.inject(HttpTestingController);
    const hydratePromise = firstValueFrom(authStore.hydrateSession());
    httpTesting.expectOne('/api/auth/me').flush(createMockUserProfile(profileOverrides));
    await hydratePromise;

    const router = TestBed.inject(Router);
    await router.navigate(['/meal-plan'], queryDate === undefined ? {} : { queryParams: { date: queryDate } });

    const fixture = TestBed.createComponent(MealPlanView);
    fixture.detectChanges();

    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/recipes').flush([recipe]);
    const weekReq = httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/meal-plans');
    await fixture.whenStable();

    return { fixture, el: fixture.nativeElement as HTMLElement, httpTesting, router, weekReq };
  }

  it('should load the ISO week of ?date and render the day strip with four Meal Slot sections', async () => {
    const { fixture, el, httpTesting, weekReq } = await setup(today, { appMode: 'macro' });
    expect(weekReq.request.params.get('weekStart')).toBe(isoWeekStartString(today));

    weekReq.flush([]);
    await fixture.whenStable();

    expect(el.querySelectorAll('[data-testid="day-strip-day"]').length).toBe(7);
    expect(el.querySelectorAll('[data-testid="meal-slot-section"]').length).toBe(4);
    expect(el.querySelector('[data-testid="day-heading"]')?.textContent?.trim()).toBeTruthy();
    // Today's plan cannot be "repeated" onto itself, and the current week is not a past week.
    expect(el.querySelector('[data-testid="repeat-day-button"]')).toBeNull();
    expect(el.querySelector('[data-testid="history-badge"]')).toBeNull();
    httpTesting.verify();
  });

  it('should show a History badge when the selected day falls in a past ISO week', async () => {
    // Seven days back always lands in the previous ISO week, whatever day the suite runs on.
    const { fixture, el, httpTesting, weekReq } = await setup(lastWeek);
    weekReq.flush([]);
    await fixture.whenStable();

    expect(weekReq.request.params.get('weekStart')).toBe(isoWeekStartString(lastWeek));
    const badge = el.querySelector('[data-testid="history-badge"]');
    expect(badge).not.toBeNull();
    expect(badge?.textContent).toContain('History');
    httpTesting.verify();
  });

  it('should fall back to local Today when ?date is missing', async () => {
    const { fixture, el, httpTesting, weekReq } = await setup(undefined);
    weekReq.flush([]);
    await fixture.whenStable();

    expect(weekReq.request.params.get('weekStart')).toBe(isoWeekStartString(today));
    expect(el.querySelector(`[data-testid="day-strip-day"][data-date="${today}"]`)).not.toBeNull();
    httpTesting.verify();
  });

  it('should fall back to local Today when ?date is invalid', async () => {
    const { fixture, el, httpTesting, weekReq } = await setup('not-a-date');
    weekReq.flush([]);
    await fixture.whenStable();

    expect(weekReq.request.params.get('weekStart')).toBe(isoWeekStartString(today));
    expect(el.querySelector(`[data-testid="day-strip-day"][data-date="${today}"]`)).not.toBeNull();
    httpTesting.verify();
  });

  it('should label the add-meal trigger "Add another" in filled slots only', async () => {
    const { fixture, el, httpTesting, weekReq } = await setup(today);
    weekReq.flush([createMockMealPlanEntry({ planDate: today, slot: 'breakfast' })]);
    await fixture.whenStable();

    const filledLabel = el.querySelector('[data-slot="breakfast"] [data-testid="slot-add-meal"]')?.textContent;
    const emptyHeaderLink = el.querySelector('[data-slot="lunch_dinner"] [data-testid="slot-add-meal"]');
    const emptyBoxButton = el.querySelector('[data-slot="lunch_dinner"] [data-testid="slot-empty-add-meal"]');
    expect(filledLabel).toContain('Add another');
    // Empty slots move the trigger into the dashed box (prototype language).
    expect(emptyHeaderLink).toBeNull();
    expect(emptyBoxButton?.textContent).toContain('Add meal');
    httpTesting.verify();
  });

  it('should navigate with ?date when a day-strip cell is tapped', async () => {
    const { fixture, el, httpTesting, router, weekReq } = await setup(today);
    weekReq.flush([]);
    await fixture.whenStable();

    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    el.querySelector<HTMLButtonElement>(`[data-testid="day-strip-day"][data-date="${anotherDayInWeek}"]`)?.click();

    expect(navigateSpy).toHaveBeenCalledWith([], { queryParams: { date: anotherDayInWeek }, replaceUrl: true });
    httpTesting.verify();
  });

  it('should show the Suggest Day button in the day header in Simple Mode', async () => {
    const { fixture, el, httpTesting, weekReq } = await setup(today);
    weekReq.flush([]);
    await fixture.whenStable();

    const button = el.querySelector('[data-testid="suggest-day-button"]');
    expect(button).not.toBeNull();
    expect(button?.textContent).toContain('Suggest day');
    httpTesting.verify();
  });

  it('should show the Suggest Day button in the day header in Macro Mode', async () => {
    const { fixture, el, httpTesting, weekReq } = await setup(today, { appMode: 'macro' });
    weekReq.flush([]);
    await fixture.whenStable();

    expect(el.querySelector('[data-testid="suggest-day-button"]')).not.toBeNull();
    httpTesting.verify();
  });

  it('should open the Suggest Day dialog for the selected date from the day header', async () => {
    const { fixture, el, httpTesting, weekReq } = await setup(lastWeek);
    weekReq.flush([]);
    await fixture.whenStable();

    const dialogService = TestBed.inject(SuggestDayDialogService);
    const openSpy = vi.spyOn(dialogService, 'open').mockReturnValue({} as never);

    el.querySelector<HTMLButtonElement>('[data-testid="suggest-day-button"]')?.click();

    expect(openSpy).toHaveBeenCalledWith(lastWeek);
    httpTesting.verify();
  });

  it('should repeat a past-week day onto an empty today directly in append mode', async () => {
    const { fixture, el, httpTesting, weekReq } = await setup(lastWeek);
    const refreshSpy = vi.spyOn(TestBed.inject(ShoppingListStore), 'refreshSilently');
    const entry = createMockMealPlanEntry({ planDate: lastWeek, slot: 'breakfast' });
    weekReq.flush([entry]);
    await fixture.whenStable();

    const repeatButton = el.querySelector<HTMLButtonElement>('[data-testid="repeat-day-button"]');
    expect(repeatButton).not.toBeNull();
    repeatButton?.click();

    const todayWeekReq = httpTesting.expectOne(
      req =>
        req.method === 'GET' &&
        req.url === '/api/meal-plans' &&
        req.params.get('weekStart') === isoWeekStartString(today)
    );
    todayWeekReq.flush([]);
    await fixture.whenStable();

    const repeatReq = httpTesting.expectOne('/api/meal-plans/repeat-day');
    expect(repeatReq.request.body).toEqual({ sourceDate: lastWeek, targetDate: today, mode: 'append' });
    repeatReq.flush([]);
    expect(refreshSpy).toHaveBeenCalledTimes(1);
    httpTesting.verify();
  });

  it('should ask Replace vs Add when repeating from a past week and today already has meals', async () => {
    const { fixture, el, httpTesting, weekReq } = await setup(lastWeek);
    const pastEntry = createMockMealPlanEntry({ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', planDate: lastWeek });
    const todayEntry = createMockMealPlanEntry({
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      planDate: today,
      slot: 'supper',
    });
    weekReq.flush([pastEntry]);
    await fixture.whenStable();

    // Stub the confirm dialog: the user picks "Replace today".
    const dialogService = TestBed.inject(RepeatDayDialogService);
    vi.spyOn(dialogService, 'open').mockReturnValue({ closed: Promise.resolve('replace') } as never);

    el.querySelector<HTMLButtonElement>('[data-testid="repeat-day-button"]')?.click();

    const todayWeekReq = httpTesting.expectOne(
      req =>
        req.method === 'GET' &&
        req.url === '/api/meal-plans' &&
        req.params.get('weekStart') === isoWeekStartString(today)
    );
    todayWeekReq.flush([todayEntry]);
    await fixture.whenStable();

    const repeatReq = httpTesting.expectOne('/api/meal-plans/repeat-day');
    expect(repeatReq.request.body).toEqual({ sourceDate: lastWeek, targetDate: today, mode: 'replace' });
    repeatReq.flush([createMockMealPlanEntry({ id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', planDate: today })]);
    await fixture.whenStable();
    httpTesting.verify();
  });

  it('should show a load error with Retry when the week request fails', async () => {
    const { fixture, el, httpTesting, weekReq } = await setup(today);
    weekReq.flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();

    const alert = el.querySelector('[data-testid="meal-plan-error-alert"]');
    expect(alert).not.toBeNull();
    expect(alert?.textContent).toContain('Could not load the meal plan');

    el.querySelector<HTMLButtonElement>('[data-testid="meal-plan-retry"]')?.click();
    const retryReq = httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/meal-plans');
    retryReq.flush([]);
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="meal-plan-error-alert"]')).toBeNull();
    httpTesting.verify();
  });
});
