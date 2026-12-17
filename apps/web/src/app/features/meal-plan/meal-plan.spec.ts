import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import type { UserProfile } from '@kajet/shared-contracts';
import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';

import { AuthStore, createMockUserProfile } from '@/core';
import { createMockRecipe } from '@/features/recipes/testing/mock-recipe';

import MealPlanView from './meal-plan';
import { addDays, isoWeekStartString, toLocalDateString } from './models/meal-plan-date';
import { RepeatDayDialogService } from './services/repeat-day-dialog.service';
import { createMockMealPlanEntry } from './testing/mock-meal-plan-entry';

describe('MealPlanView', () => {
  const recipe = createMockRecipe({ title: 'Shakshuka with Feta' });
  const today = toLocalDateString(new Date());
  const yesterday = toLocalDateString(addDays(new Date(), -1));
  const tomorrow = toLocalDateString(addDays(new Date(), 1));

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
    const { el, httpTesting, weekReq } = await setup(today, { appMode: 'macro' });
    expect(weekReq.request.params.get('weekStart')).toBe(isoWeekStartString(today));

    weekReq.flush([]);
    await new Promise(resolve => setTimeout(resolve, 0));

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
    const lastWeek = toLocalDateString(addDays(new Date(), -7));
    const { el, httpTesting, weekReq } = await setup(lastWeek);
    weekReq.flush([]);
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(weekReq.request.params.get('weekStart')).toBe(isoWeekStartString(lastWeek));
    const badge = el.querySelector('[data-testid="history-badge"]');
    expect(badge).not.toBeNull();
    expect(badge?.textContent).toContain('History');
    httpTesting.verify();
  });

  it('should fall back to local Today when ?date is missing', async () => {
    const { el, httpTesting, weekReq } = await setup(undefined);
    weekReq.flush([]);
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(weekReq.request.params.get('weekStart')).toBe(isoWeekStartString(today));
    expect(el.querySelector(`[data-testid="day-strip-day"][data-date="${today}"]`)).not.toBeNull();
    httpTesting.verify();
  });

  it('should fall back to local Today when ?date is invalid', async () => {
    const { el, httpTesting, weekReq } = await setup('not-a-date');
    weekReq.flush([]);
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(weekReq.request.params.get('weekStart')).toBe(isoWeekStartString(today));
    expect(el.querySelector(`[data-testid="day-strip-day"][data-date="${today}"]`)).not.toBeNull();
    httpTesting.verify();
  });

  it('should label the add-meal trigger "Add another" in filled slots only', async () => {
    const { el, httpTesting, weekReq } = await setup(today);
    weekReq.flush([createMockMealPlanEntry({ planDate: today, slot: 'breakfast' })]);
    await new Promise(resolve => setTimeout(resolve, 0));

    const filledLabel = el.querySelector('[data-slot="breakfast"] [data-testid="slot-add-meal"]')?.textContent;
    const emptyLabel = el.querySelector('[data-slot="lunch_dinner"] [data-testid="slot-add-meal"]')?.textContent;
    expect(filledLabel).toContain('Add another');
    expect(emptyLabel).toContain('Add meal');
    httpTesting.verify();
  });

  it('should navigate with ?date when a day-strip cell is tapped', async () => {
    const { el, httpTesting, router, weekReq } = await setup(today);
    weekReq.flush([]);
    await new Promise(resolve => setTimeout(resolve, 0));

    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    el.querySelector<HTMLButtonElement>(`[data-testid="day-strip-day"][data-date="${tomorrow}"]`)?.click();

    expect(navigateSpy).toHaveBeenCalledWith([], { queryParams: { date: tomorrow }, replaceUrl: true });
    httpTesting.verify();
  });

  it('should repeat a past day onto an empty today directly in append mode', async () => {
    const { el, httpTesting, weekReq } = await setup(yesterday);
    const entry = createMockMealPlanEntry({ planDate: yesterday, slot: 'breakfast' });
    weekReq.flush([entry]);
    await new Promise(resolve => setTimeout(resolve, 0));

    const repeatButton = el.querySelector<HTMLButtonElement>('[data-testid="repeat-day-button"]');
    expect(repeatButton).not.toBeNull();
    repeatButton?.click();
    await new Promise(resolve => setTimeout(resolve, 0));

    const repeatReq = httpTesting.expectOne('/api/meal-plans/repeat-day');
    expect(repeatReq.request.body).toEqual({ sourceDate: yesterday, targetDate: today, mode: 'append' });
    repeatReq.flush([]);
    httpTesting.verify();
  });

  it('should ask Replace vs Add when today already has meals', async () => {
    const { fixture, el, httpTesting, weekReq } = await setup(yesterday);
    const pastEntry = createMockMealPlanEntry({ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', planDate: yesterday });
    const todayEntry = createMockMealPlanEntry({
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      planDate: today,
      slot: 'supper',
    });
    weekReq.flush([pastEntry, todayEntry]);
    await new Promise(resolve => setTimeout(resolve, 0));

    // Stub the confirm dialog: the user picks "Replace today".
    const dialogService = TestBed.inject(RepeatDayDialogService);
    vi.spyOn(dialogService, 'open').mockReturnValue({ closed: Promise.resolve('replace') } as never);

    el.querySelector<HTMLButtonElement>('[data-testid="repeat-day-button"]')?.click();
    await fixture.whenStable();

    const repeatReq = httpTesting.expectOne('/api/meal-plans/repeat-day');
    expect(repeatReq.request.body).toEqual({ sourceDate: yesterday, targetDate: today, mode: 'replace' });
    repeatReq.flush([createMockMealPlanEntry({ id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', planDate: today })]);
    await fixture.whenStable();
    httpTesting.verify();
  });

  it('should show a load error with Retry when the week request fails', async () => {
    const { el, httpTesting, weekReq } = await setup(today);
    weekReq.flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });
    await new Promise(resolve => setTimeout(resolve, 0));

    const alert = el.querySelector('[data-testid="meal-plan-error-alert"]');
    expect(alert).not.toBeNull();
    expect(alert?.textContent).toContain('Could not load the meal plan');

    el.querySelector<HTMLButtonElement>('[data-testid="meal-plan-retry"]')?.click();
    const retryReq = httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/meal-plans');
    retryReq.flush([]);
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(el.querySelector('[data-testid="meal-plan-error-alert"]')).toBeNull();
    httpTesting.verify();
  });
});
