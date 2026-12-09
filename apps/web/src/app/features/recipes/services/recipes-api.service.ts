import { HttpClient, HttpParams, type HttpResponse } from '@angular/common/http';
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
    let params = new HttpParams();
    if (query.search?.trim()) params = params.set('search', query.search.trim());
    if (query.slot) params = params.set('slot', query.slot);
    if (query.tag?.trim()) params = params.set('tag', query.tag.trim());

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
    let params = new HttpParams();
    if (query.portions !== undefined) params = params.set('portions', String(query.portions));
    if (query.unit) params = params.set('unit', query.unit);
    if (query.lang) params = params.set('lang', query.lang);

    return this.#http.get(`${this.#apiBase}/recipes/${id}/pdf`, {
      params,
      responseType: 'blob',
      observe: 'response',
    });
  }
}
