import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import type { ProductResponse } from '@kajet/shared-contracts';

import { ProductsApiService } from './products-api.service';

function createMockProduct(overrides: Partial<ProductResponse> = {}): ProductResponse {
  return {
    id: '77777777-7777-4777-8777-777777777777',
    name: 'Protein bar',
    brand: null,
    aisle: 'other',
    source: 'personal',
    defaultUnit: 'pcs',
    gramsPerPiece: 100,
    macrosPer100g: { kcal: 210, proteinG: 20, carbsG: 18, fatG: 7 },
    ...overrides,
  };
}

describe('ProductsApiService', () => {
  function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    return {
      service: TestBed.inject(ProductsApiService),
      httpTesting: TestBed.inject(HttpTestingController),
    };
  }

  it('should GET personal products without a search parameter when none is given', () => {
    const { service, httpTesting } = setup();

    service.list().subscribe();

    const req = httpTesting.expectOne(r => r.method === 'GET' && r.url === '/api/products');
    expect(req.request.params.has('search')).toBe(false);
    req.flush([createMockProduct()]);
    httpTesting.verify();
  });

  it('should pass the search query parameter through to the API', () => {
    const { service, httpTesting } = setup();

    service.list('latte').subscribe();

    const req = httpTesting.expectOne(r => r.method === 'GET' && r.url === '/api/products');
    expect(req.request.params.get('search')).toBe('latte');
    req.flush([]);
    httpTesting.verify();
  });

  it('should DELETE a personal product by id', () => {
    const { service, httpTesting } = setup();

    service.remove('77777777-7777-4777-8777-777777777777').subscribe();

    const req = httpTesting.expectOne('/api/products/77777777-7777-4777-8777-777777777777');
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
    httpTesting.verify();
  });
});
