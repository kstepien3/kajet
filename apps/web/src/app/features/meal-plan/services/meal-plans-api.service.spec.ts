import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import type {
  ApplySuggestedDayInput,
  CreateMealPlanEntryInput,
  LighterSwapResponse,
  MealPlanEntryResponse,
  SlotSuggestionResponse,
  SuggestDayRequest,
  SuggestDayResponse,
} from '@kajet/shared-contracts';

import { MealPlansApiService } from './meal-plans-api.service';

function createEntry(overrides: Partial<MealPlanEntryResponse> = {}): MealPlanEntryResponse {
  return {
    id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
    userId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    householdId: null,
    planDate: '2026-12-14',
    slot: 'breakfast',
    recipeId: '11111111-1111-4111-8111-111111111111',
    entryKind: 'recipe',
    cookPortions: 2,
    eatPortions: 1,
    eatUnit: 'portion',
    eatingOut: false,
    customLabel: null,
    quickMacros: null,
    components: null,
    computedMacros: { kcal: 390, proteinG: 22, carbsG: 26, fatG: 21 },
    createdAt: '2026-12-14T06:00:00.000Z',
    updatedAt: '2026-12-14T06:00:00.000Z',
    ...overrides,
  };
}

describe('MealPlansApiService', () => {
  function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    return {
      service: TestBed.inject(MealPlansApiService),
      httpTesting: TestBed.inject(HttpTestingController),
    };
  }

  it('should GET the ISO week with the weekStart query parameter', () => {
    const { service, httpTesting } = setup();

    service.listWeek('2026-12-14').subscribe();

    const req = httpTesting.expectOne(r => r.url === '/api/meal-plans' && r.params.get('weekStart') === '2026-12-14');
    expect(req.request.method).toBe('GET');
    req.flush([createEntry()]);
    httpTesting.verify();
  });

  it('should POST a new entry to /api/meal-plans', () => {
    const { service, httpTesting } = setup();
    const entry = createEntry();
    const input: CreateMealPlanEntryInput = {
      planDate: '2026-12-14',
      slot: 'breakfast',
      recipeId: entry.recipeId,
      cookPortions: 2,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      saveQuickAsProduct: false,
    };

    service.create(input).subscribe();

    const req = httpTesting.expectOne('/api/meal-plans');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(input);
    req.flush(entry);
    httpTesting.verify();
  });

  it('should PATCH /api/meal-plans/:id with a partial payload', () => {
    const { service, httpTesting } = setup();
    const entry = createEntry({ cookPortions: 2.5 });

    service.update(entry.id, { cookPortions: 2.5 }).subscribe();

    const req = httpTesting.expectOne(`/api/meal-plans/${entry.id}`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ cookPortions: 2.5 });
    req.flush(entry);
    httpTesting.verify();
  });

  it('should DELETE /api/meal-plans/:id', () => {
    const { service, httpTesting } = setup();
    const entry = createEntry();

    service.remove(entry.id).subscribe();

    const req = httpTesting.expectOne(`/api/meal-plans/${entry.id}`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
    httpTesting.verify();
  });

  it('should POST repeat-day and resolve with the target day entries', () => {
    const { service, httpTesting } = setup();
    const target = createEntry({ id: 'ffffffff-ffff-4fff-8fff-ffffffffffff', planDate: '2026-12-15' });

    service.repeatDay({ sourceDate: '2026-12-14', targetDate: '2026-12-15', mode: 'append' }).subscribe();

    const req = httpTesting.expectOne('/api/meal-plans/repeat-day');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ sourceDate: '2026-12-14', targetDate: '2026-12-15', mode: 'append' });
    req.flush([target]);
    httpTesting.verify();
  });

  it('should GET slot suggestions for a date and slot with limit and seed query parameters', () => {
    const { service, httpTesting } = setup();
    const response: SlotSuggestionResponse = {
      planDate: '2026-12-14',
      slot: 'lunch_dinner',
      usedFallback: false,
      items: [
        {
          recipeId: '11111111-1111-4111-8111-111111111111',
          title: 'Shakshuka with Feta',
          imageUrl: null,
          totalTimeMinutes: 25,
          baseServings: 2,
          matchesSlot: true,
          alreadyPlannedToday: false,
          recentlyPlannedDaysAgo: null,
          macrosPerPortion: { kcal: 390, proteinG: 22, carbsG: 26, fatG: 21 },
        },
      ],
    };
    let received: SlotSuggestionResponse | undefined;

    service.getSlotSuggestions({ date: '2026-12-14', slot: 'lunch_dinner', limit: 10, seed: 3 }).subscribe(value => {
      received = value;
    });

    const req = httpTesting.expectOne(r => r.url === '/api/meal-plans/suggestions/slot');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('date')).toBe('2026-12-14');
    expect(req.request.params.get('slot')).toBe('lunch_dinner');
    expect(req.request.params.get('limit')).toBe('10');
    expect(req.request.params.get('seed')).toBe('3');
    req.flush(response);

    expect(received).toEqual(response);
    httpTesting.verify();
  });

  it('should GET lighter swap candidates for an entry id', () => {
    const { service, httpTesting } = setup();
    const entryId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
    const response: LighterSwapResponse = {
      targetEntryId: entryId,
      targetSlot: 'lunch_dinner',
      targetRecipeId: '11111111-1111-4111-8111-111111111111',
      targetTitle: 'Beef goulash',
      currentKcal: 620,
      dailyKcal: 2100,
      dailyKcalGoal: 2000,
      overKcal: 100,
      candidates: [
        {
          kind: 'recipe',
          recipeId: '22222222-2222-4222-8222-222222222222',
          title: 'Grilled chicken salad',
          imageUrl: null,
          totalTimeMinutes: 20,
          eatPortions: 1,
          eatUnit: 'portion',
          kcal: 380,
          proteinG: 32,
          carbsG: 18,
          fatG: 14,
          kcalSaved: 240,
          fitsDailyGoal: true,
        },
        {
          kind: 'self_reduction',
          recipeId: '11111111-1111-4111-8111-111111111111',
          title: 'Beef goulash',
          imageUrl: null,
          totalTimeMinutes: 90,
          eatPortions: 1,
          eatUnit: 'portion',
          kcal: 310,
          proteinG: 20,
          carbsG: 30,
          fatG: 12,
          kcalSaved: 310,
          fitsDailyGoal: true,
        },
      ],
    };
    let received: LighterSwapResponse | undefined;

    service.getLighterSwaps(entryId).subscribe(value => {
      received = value;
    });

    const req = httpTesting.expectOne(r => r.url === '/api/meal-plans/suggestions/lighter');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('entryId')).toBe(entryId);
    req.flush(response);

    expect(received).toEqual(response);
    httpTesting.verify();
  });

  it('should POST the suggested-day request and resolve with the preview', () => {
    const { service, httpTesting } = setup();
    const input: SuggestDayRequest = { planDate: '2026-12-14', mode: 'fill_empty', seed: 3 };
    const response: SuggestDayResponse = {
      planDate: '2026-12-14',
      mode: 'fill_empty',
      picks: [
        {
          slot: 'lunch_dinner',
          recipeId: '11111111-1111-4111-8111-111111111111',
          title: 'Shakshuka with Feta',
          imageUrl: null,
          totalTimeMinutes: 25,
          cookPortions: 2,
          eatPortions: 1,
          eatUnit: 'portion',
          macros: { kcal: 390, proteinG: 22, carbsG: 26, fatG: 21 },
        },
      ],
      occupiedSlots: ['breakfast'],
      totals: { kcal: 390, proteinG: 22, carbsG: 26, fatG: 21 },
      missingMacroSlots: [],
      dailyKcalGoal: 2000,
    };
    let received: SuggestDayResponse | undefined;

    service.suggestDay(input).subscribe(value => {
      received = value;
    });

    const req = httpTesting.expectOne('/api/meal-plans/suggestions/day');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(input);
    req.flush(response);

    expect(received).toEqual(response);
    httpTesting.verify();
  });

  it('should POST the suggested-day apply payload and resolve with the day entries', () => {
    const { service, httpTesting } = setup();
    const input: ApplySuggestedDayInput = {
      planDate: '2026-12-14',
      mode: 'replace',
      picks: [{ slot: 'breakfast', recipeId: '11111111-1111-4111-8111-111111111111' }],
    };
    const entries = [createEntry()];
    let received: MealPlanEntryResponse[] | undefined;

    service.applySuggestedDay(input).subscribe(value => {
      received = value;
    });

    const req = httpTesting.expectOne('/api/meal-plans/suggestions/day/apply');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(input);
    req.flush(entries);

    expect(received).toEqual(entries);
    httpTesting.verify();
  });
});
