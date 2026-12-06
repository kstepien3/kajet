import { Component, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form, validateStandardSchema } from '@angular/forms/signals';
import { TranslocoService } from '@jsverse/transloco';
import { type CreateRecipeInput, CreateRecipeSchema } from '@kajet/shared-contracts';

import { withTranslatedSchema } from './with-translated-schema';

describe('withTranslatedSchema (recipe validation)', () => {
  @Component({
    selector: 'app-recipe-schema-host',
    template: '',
  })
  class RecipeHostComponent {
    readonly transloco = inject(TranslocoService);

    readonly model = signal<CreateRecipeInput>({
      title: 'Tomato Soup',
      sourceType: 'imported',
      sourceUrl: 'https://example.com/soup',
      isPublic: false,
      defaultSlots: [],
      tags: [],
      activeTimeMinutes: 15,
      totalTimeMinutes: 30,
      baseServings: 2,
      equipment: [],
      unitConversions: {},
      ingredients: [
        {
          id: 'ing-1',
          customName: 'Tomatoes',
          quantity: 500,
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
    });

    readonly translatedSchema = withTranslatedSchema(CreateRecipeSchema);

    readonly testForm = form(this.model, schemaPath => {
      validateStandardSchema(schemaPath, this.translatedSchema);
    });
  }

  async function setup() {
    await TestBed.configureTestingModule({
      imports: [RecipeHostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(RecipeHostComponent);
    await fixture.whenStable();
    const host = fixture.componentInstance;

    return { fixture, host, transloco: host.transloco };
  }

  it('should translate invalid URL, empty array, and cross-field recipe errors in en and pl', async () => {
    const { fixture, host, transloco } = await setup();

    host.model.update(model => ({
      ...model,
      sourceUrl: 'not-a-url',
      totalTimeMinutes: 5,
      ingredients: [],
    }));
    await fixture.whenStable();

    expect(
      host.testForm
        .sourceUrl?.()
        ?.errors()
        .map(e => e.message)
    ).toContain('Enter a valid URL');
    expect(
      host.testForm
        .totalTimeMinutes()
        .errors()
        .map(e => e.message)
    ).toContain('Total time cannot be less than active time');
    expect(
      host.testForm
        .ingredients()
        .errors()
        .map(e => e.message)
    ).toContain('Add at least 1 item');

    transloco.setActiveLang('pl');
    await fixture.whenStable();

    expect(
      host.testForm
        .sourceUrl?.()
        ?.errors()
        .map(e => e.message)
    ).toContain('Podaj poprawny adres URL');
    expect(
      host.testForm
        .totalTimeMinutes()
        .errors()
        .map(e => e.message)
    ).toContain('Całkowity czas nie może być krótszy niż czas pracy');
    expect(
      host.testForm
        .ingredients()
        .errors()
        .map(e => e.message)
    ).toContain('Dodaj co najmniej 1 element');
  });
});
