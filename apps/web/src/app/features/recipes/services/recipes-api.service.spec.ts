import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { RecipesApiService } from './recipes-api.service';

describe('RecipesApiService', () => {
  function setup() {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()],
    });

    const service = TestBed.inject(RecipesApiService);
    const httpTesting = TestBed.inject(HttpTestingController);
    return { service, httpTesting };
  }

  it('should request GET /api/recipes/:id/pdf as a Blob with portions, unit, and lang query params', async () => {
    const { service, httpTesting } = setup();
    const pdfBlob = new Blob(['%PDF-1.4'], { type: 'application/pdf' });

    const responsePromise = firstValueFrom(
      service.downloadPdf('11111111-1111-4111-8111-111111111111', {
        portions: 2.5,
        unit: 'g',
        lang: 'pl',
      })
    );

    const req = httpTesting.expectOne(
      request =>
        request.url === '/api/recipes/11111111-1111-4111-8111-111111111111/pdf' &&
        request.params.get('portions') === '2.5' &&
        request.params.get('unit') === 'g' &&
        request.params.get('lang') === 'pl'
    );
    expect(req.request.method).toBe('GET');
    expect(req.request.responseType).toBe('blob');
    req.flush(pdfBlob, {
      headers: { 'Content-Disposition': 'attachment; filename="szakszuka.pdf"' },
    });

    const response = await responsePromise;
    expect(response.body).toEqual(pdfBlob);
    expect(response.headers.get('Content-Disposition')).toContain('szakszuka.pdf');
    httpTesting.verify();
  });
});
