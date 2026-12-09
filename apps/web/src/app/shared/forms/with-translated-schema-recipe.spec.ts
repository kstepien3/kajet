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

  function baseRecipe(): CreateRecipeInput {
    return {
      title: 'Tomato Soup',
      sourceType: 'original',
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
        { id: 'step-1', order: 0, instruction: 'Simmer tomatoes.', isBackground: false, ingredientIds: ['ing-1'] },
      ],
    };
  }

  /**
   * Every English message matched by `CUSTOM_MESSAGE_KEY_MAP` / the substring
   * rules in `with-translated-schema.ts` must still fire from the real Zod
   * contract and surface its translated `ERRORS.*` copy. If shared-contracts
   * rewords a message, the mapping silently stops matching and the raw string
   * leaks through untranslated — these assertions then fail.
   */
  const driftCases: { readonly rule: string; readonly payload: CreateRecipeInput; readonly expected: string }[] = [
    {
      rule: 'totalTimeMinutes below activeTimeMinutes',
      payload: { ...baseRecipe(), totalTimeMinutes: 5 },
      expected: 'Total time cannot be less than active time',
    },
    {
      rule: 'imported recipe marked public',
      payload: { ...baseRecipe(), sourceType: 'imported', isPublic: true },
      expected: 'Imported recipes are strictly private and cannot be published',
    },
    {
      rule: 'ingredient without productId or customName',
      payload: {
        ...baseRecipe(),
        ingredients: [{ id: 'ing-1', quantity: 500, unit: 'g', aisle: 'produce', optional: false, isStaple: false }],
      },
      expected: 'Ingredient name is required',
    },
    {
      rule: 'duplicate micro-step id',
      payload: {
        ...baseRecipe(),
        steps: [
          { id: 'step-1', order: 0, instruction: 'Simmer tomatoes.', isBackground: false, ingredientIds: ['ing-1'] },
          { id: 'step-1', order: 1, instruction: 'Blend.', isBackground: false, ingredientIds: ['ing-1'] },
        ],
      },
      expected: 'Duplicate step identifier',
    },
    {
      rule: 'step dependency on an unknown or later step',
      payload: {
        ...baseRecipe(),
        steps: [
          {
            id: 'step-1',
            order: 0,
            instruction: 'Simmer tomatoes.',
            isBackground: false,
            dependsOnStepId: 'step-2',
            ingredientIds: ['ing-1'],
          },
          { id: 'step-2', order: 1, instruction: 'Blend.', isBackground: false, ingredientIds: ['ing-1'] },
        ],
      },
      expected: 'Step dependency must reference an earlier step',
    },
    {
      rule: 'step referencing a missing ingredient',
      payload: {
        ...baseRecipe(),
        steps: [
          {
            id: 'step-1',
            order: 0,
            instruction: 'Simmer tomatoes.',
            isBackground: false,
            ingredientIds: ['ghost'],
          },
        ],
      },
      expected: 'Step references a missing ingredient',
    },
  ];

  it('should translate every custom recipe contract message so rewording cannot silently drop translations', async () => {
    const { host } = await setup();
    const schema = host.translatedSchema;

    for (const { rule, payload, expected } of driftCases) {
      const result = await schema['~standard'].validate(payload);
      const messages = (result.issues ?? []).map(issue => issue.message);
      expect(messages, rule).toContain(expected);
    }
  });
});
