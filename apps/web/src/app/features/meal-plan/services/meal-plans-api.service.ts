import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env/environment';
import type {
  CreateMealPlanEntryInput,
  MealPlanEntryResponse,
  RepeatDayInput,
  UpdateMealPlanEntryInput,
} from '@kajet/shared-contracts';
import type { Observable } from 'rxjs';

@Service()
export class MealPlansApiService {
  readonly #apiBase = environment.api;
  readonly #http = inject(HttpClient);

  /** Flat array of the ISO week (Mon-Sun) containing `weekStart`, ordered by date then slot. */
  listWeek(weekStart: string): Observable<MealPlanEntryResponse[]> {
    return this.#http.get<MealPlanEntryResponse[]>(`${this.#apiBase}/meal-plans`, {
      params: { weekStart },
    });
  }

  create(input: CreateMealPlanEntryInput): Observable<MealPlanEntryResponse> {
    return this.#http.post<MealPlanEntryResponse>(`${this.#apiBase}/meal-plans`, input);
  }

  update(id: string, input: UpdateMealPlanEntryInput): Observable<MealPlanEntryResponse> {
    return this.#http.patch<MealPlanEntryResponse>(`${this.#apiBase}/meal-plans/${id}`, input);
  }

  remove(id: string): Observable<void> {
    return this.#http.delete<void>(`${this.#apiBase}/meal-plans/${id}`);
  }

  /** Copies `sourceDate` entries onto `targetDate`; resolves with the target day's entries after the op. */
  repeatDay(input: RepeatDayInput): Observable<MealPlanEntryResponse[]> {
    return this.#http.post<MealPlanEntryResponse[]>(`${this.#apiBase}/meal-plans/repeat-day`, input);
  }
}
