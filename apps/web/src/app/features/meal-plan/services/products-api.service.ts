import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import type { Observable } from 'rxjs';

import { environment } from '@env/environment';
import type { ProductResponse } from '@kajet/shared-contracts';

/** HTTP client for Member-owned personal Products. */
@Service()
export class ProductsApiService {
  readonly #apiBase = environment.api;
  readonly #http = inject(HttpClient);

  /** Personal Products ordered by name; `search` narrows to a name substring when given. */
  list(search?: string): Observable<ProductResponse[]> {
    const params: Record<string, string> = search ? { search } : {};
    return this.#http.get<ProductResponse[]>(`${this.#apiBase}/products`, { params });
  }

  remove(id: string): Observable<void> {
    return this.#http.delete<void>(`${this.#apiBase}/products/${id}`);
  }
}
