import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import type { CreateMealPlanEntryInput, MealPlanEntryResponse } from '@kajet/shared-contracts';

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

    const req = httpTesting.expectOne(
      r => r.url === '/api/meal-plans' && r.params.get('weekStart') === '2026-12-14'
    );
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
});
