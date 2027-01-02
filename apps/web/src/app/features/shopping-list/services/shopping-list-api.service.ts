import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import type { Observable } from 'rxjs';

import { environment } from '@env/environment';
import type {
  CreateManualShoppingItemInput,
  CreatePantryStapleInput,
  PantryStaple,
  ShoppingListItem,
  ShoppingListResponse,
  UpdateManualShoppingItemInput,
  UpdatePantryStapleInput,
} from '@kajet/shared-contracts';

@Service()
export class ShoppingListApiService {
  readonly #apiBase = environment.api;
  readonly #http = inject(HttpClient);

  list(anchorDate: string, dates: readonly string[]): Observable<ShoppingListResponse> {
    return this.#http.get<ShoppingListResponse>(`${this.#apiBase}/shopping-list`, {
      params: { anchorDate, dates: dates.join(',') },
    });
  }

  create(input: CreateManualShoppingItemInput): Observable<ShoppingListItem> {
    return this.#http.post<ShoppingListItem>(`${this.#apiBase}/shopping-list/items`, input);
  }

  update(id: string, input: UpdateManualShoppingItemInput): Observable<ShoppingListItem> {
    return this.#http.patch<ShoppingListItem>(`${this.#apiBase}/shopping-list/items/${id}`, input);
  }

  remove(id: string): Observable<void> {
    return this.#http.delete<void>(`${this.#apiBase}/shopping-list/items/${id}`);
  }

  listStaples(anchorDate: string): Observable<PantryStaple[]> {
    return this.#http.get<PantryStaple[]>(`${this.#apiBase}/pantry-staples`, {
      params: { anchorDate },
    });
  }

  createStaple(input: CreatePantryStapleInput): Observable<PantryStaple> {
    return this.#http.post<PantryStaple>(`${this.#apiBase}/pantry-staples`, input);
  }

  updateStaple(id: string, input: UpdatePantryStapleInput): Observable<PantryStaple> {
    return this.#http.patch<PantryStaple>(`${this.#apiBase}/pantry-staples/${id}`, input);
  }

  deleteStaple(id: string): Observable<void> {
    return this.#http.delete<void>(`${this.#apiBase}/pantry-staples/${id}`);
  }

  addStapleToList(id: string, anchorDate: string): Observable<PantryStaple> {
    return this.#http.post<PantryStaple>(`${this.#apiBase}/pantry-staples/${id}/add-to-list`, { anchorDate });
  }
}
