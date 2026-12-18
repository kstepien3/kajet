import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env/environment';
import type { ProductResponse } from '@kajet/shared-contracts';
import type { Observable } from 'rxjs';

/**
 * Read-only seam for Member-owned Products backing the Compound Meal builder's product
 * picker (GET /api/products, name-ascending). Write endpoints arrive with Slice 4C's
 * Quick Kcal reuse.
 */
@Service()
export class ProductsApiService {
  readonly #apiBase = environment.api;
  readonly #http = inject(HttpClient);

  list(): Observable<ProductResponse[]> {
    return this.#http.get<ProductResponse[]>(`${this.#apiBase}/products`);
  }
}
