import { HttpClient, type HttpResponse } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import type { Observable } from 'rxjs';

import { environment } from '@env/environment';
import type {
  CreateRecipeInput,
  RecipeListQuery,
  RecipePdfQuery,
  RecipeResponse,
  UpdateRecipeInput,
} from '@kajet/shared-contracts';

@Service()
export class RecipesApiService {
  readonly #apiBase = environment.api;
  readonly #http = inject(HttpClient);

  list(query: RecipeListQuery = {}): Observable<RecipeResponse[]> {
    const search = query.search?.trim();
    const tag = query.tag?.trim();

    return this.#http.get<RecipeResponse[]>(`${this.#apiBase}/recipes`, {
      // Angular's fromObject stringifies every value (undefined included), so
      // each key is spread in only when it carries one.
      params: {
        ...(search ? { search } : {}),
        ...(query.slot ? { slot: query.slot } : {}),
        ...(tag ? { tag } : {}),
      },
    });
  }

  getById(id: string): Observable<RecipeResponse> {
    return this.#http.get<RecipeResponse>(`${this.#apiBase}/recipes/${id}`);
  }

  create(input: CreateRecipeInput): Observable<RecipeResponse> {
    return this.#http.post<RecipeResponse>(`${this.#apiBase}/recipes`, input);
  }

  update(id: string, input: UpdateRecipeInput): Observable<RecipeResponse> {
    return this.#http.patch<RecipeResponse>(`${this.#apiBase}/recipes/${id}`, input);
  }

  delete(id: string): Observable<void> {
    return this.#http.delete<void>(`${this.#apiBase}/recipes/${id}`);
  }

  downloadPdf(id: string, query: RecipePdfQuery = {}): Observable<HttpResponse<Blob>> {
    return this.#http.get(`${this.#apiBase}/recipes/${id}/pdf`, {
      params: {
        ...(query.portions !== undefined ? { portions: query.portions } : {}),
        ...(query.unit ? { unit: query.unit } : {}),
        ...(query.lang ? { lang: query.lang } : {}),
      },
      responseType: 'blob',
      observe: 'response',
    });
  }
}
