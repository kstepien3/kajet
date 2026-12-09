import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { CreateRecipeInput, UpdateRecipeInput } from '@kajet/shared-contracts';
import { firstValueFrom } from 'rxjs';

import { createMockRecipe } from '../testing/mock-recipe';
import { RecipesApiService } from './recipes-api.service';

describe('RecipesApiService', () => {
  const mockRecipe = createMockRecipe();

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

  it('should send POST /api/recipes when creating a recipe', async () => {
    const { service, httpTesting } = setup();
    const payload: CreateRecipeInput = {
      title: 'Shakshuka with Feta',
      sourceType: 'original',
      isPublic: false,
      defaultSlots: [],
      tags: ['#breakfast'],
      activeTimeMinutes: 10,
      totalTimeMinutes: 20,
      baseServings: 2,
      equipment: ['pan'],
      unitConversions: {},
      ingredients: [
        {
          id: 'ing-1',
          customName: 'Tomatoes',
          quantity: 400,
          unit: 'g',
          aisle: 'produce',
          optional: false,
          isStaple: false,
        },
      ],
      steps: [
        {
          id: 'step-1',
          order: 0,
          instruction: 'Simmer tomatoes.',
          isBackground: false,
          ingredientIds: ['ing-1'],
        },
      ],
    };

    const resultPromise = firstValueFrom(service.create(payload));
    const req = httpTesting.expectOne('/api/recipes');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(payload);
    req.flush(mockRecipe);

    const created = await resultPromise;
    expect(created).toEqual(mockRecipe);
    httpTesting.verify();
  });

  it('should send PATCH /api/recipes/:id when updating a recipe', async () => {
    const { service, httpTesting } = setup();
    const payload: UpdateRecipeInput = {
      title: 'Updated Shakshuka',
      note: null,
    };

    const resultPromise = firstValueFrom(service.update(mockRecipe.id, payload));
    const req = httpTesting.expectOne(`/api/recipes/${mockRecipe.id}`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual(payload);
    req.flush({ ...mockRecipe, title: 'Updated Shakshuka', note: null });

    const updated = await resultPromise;
    expect(updated.title).toBe('Updated Shakshuka');
    httpTesting.verify();
  });
});
