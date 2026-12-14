import { HttpClient, type HttpResponse } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env/environment';
import type {
  CreateRecipeInput,
  RecipeListQuery,
  RecipePdfQuery,
  RecipeResponse,
  UpdateRecipeInput,
} from '@kajet/shared-contracts';
import type { Observable } from 'rxjs';

@Service()
export class RecipesApiService {
  readonly #apiBase = environment.api;
  readonly #http = inject(HttpClient);

  list(query: RecipeListQuery = {}): Observable<RecipeResponse[]> {
    const params: Record<string, string> = {};
    if (query.search?.trim()) params['search'] = query.search.trim();
    if (query.slot) params['slot'] = query.slot;
    if (query.tag?.trim()) params['tag'] = query.tag.trim();

    return this.#http.get<RecipeResponse[]>(`${this.#apiBase}/recipes`, { params });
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
    const params: Record<string, string | number> = {};
    if (query.portions !== undefined) params['portions'] = query.portions;
    if (query.unit) params['unit'] = query.unit;
    if (query.lang) params['lang'] = query.lang;

    return this.#http.get(`${this.#apiBase}/recipes/${id}/pdf`, {
      params,
      responseType: 'blob',
      observe: 'response',
    });
  }
}
