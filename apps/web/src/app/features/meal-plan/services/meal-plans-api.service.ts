import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env/environment';
import type {
  ApplySuggestedDayInput,
  CreateMealPlanEntryInput,
  LighterSwapResponse,
  MealPlanEntryResponse,
  RepeatDayInput,
  SlotSuggestionQuery,
  SlotSuggestionResponse,
  SuggestDayRequest,
  SuggestDayResponse,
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

  getSlotSuggestions(query: SlotSuggestionQuery): Observable<SlotSuggestionResponse> {
    return this.#http.get<SlotSuggestionResponse>(`${this.#apiBase}/meal-plans/suggestions/slot`, {
      params: { date: query.date, slot: query.slot, limit: query.limit, seed: query.seed },
    });
  }

  getLighterSwaps(entryId: string): Observable<LighterSwapResponse> {
    return this.#http.get<LighterSwapResponse>(`${this.#apiBase}/meal-plans/suggestions/lighter`, {
      params: { entryId },
    });
  }

  /** Preview of a whole suggested day for `planDate`; nothing is persisted until `applySuggestedDay`. */
  suggestDay(input: SuggestDayRequest): Observable<SuggestDayResponse> {
    return this.#http.post<SuggestDayResponse>(`${this.#apiBase}/meal-plans/suggestions/day`, input);
  }

  /** Persists the exact previewed `{ slot, recipeId }[]` picks and resolves with the date's entries after the op. */
  applySuggestedDay(input: ApplySuggestedDayInput): Observable<MealPlanEntryResponse[]> {
    return this.#http.post<MealPlanEntryResponse[]>(`${this.#apiBase}/meal-plans/suggestions/day/apply`, input);
  }
}
