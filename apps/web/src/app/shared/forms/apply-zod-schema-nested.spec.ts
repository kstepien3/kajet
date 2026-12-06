import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form, FormField, MAX_LENGTH, MIN_LENGTH, MIN_NUMBER, REQUIRED } from '@angular/forms/signals';
import { ZenInput } from '@ui/input';
import { z } from 'zod';

import { applyZodSchema } from './apply-zod-schema';

const NestedFixtureSchema = z
  .object({
    title: z.string().trim().min(1).max(80),
    activeTimeMinutes: z.number().int().nonnegative(),
    totalTimeMinutes: z.number().int().nonnegative(),
    unitConversions: z.object({
      yieldLabel: z.string().trim().min(1).max(120).nullable(),
      gramsPerPortion: z.number().positive().nullable(),
    }),
    perPortionMacrosOverride: z.object({
      kcal: z.number().nonnegative().nullable(),
      proteinG: z.number().nonnegative(),
    }),
    optionalNutritionNote: z
      .object({
        kcal: z.number().nonnegative(),
      })
      .optional(),
    ingredients: z
      .array(
        z.object({
          customName: z.string().trim().min(1).max(160),
          quantity: z.number().positive(),
        })
      )
      .min(1),
    steps: z
      .array(
        z.object({
          label: z.string().trim().min(1).max(80).nullable(),
          instruction: z.string().trim().min(1).max(600),
          timerSeconds: z.number().int().positive().nullable(),
        })
      )
      .min(1),
  })
  .superRefine((value, ctx) => {
    if (value.totalTimeMinutes < value.activeTimeMinutes) {
      ctx.addIssue({
        code: 'custom',
        path: ['totalTimeMinutes'],
        message: 'totalTimeMinutes cannot be less than activeTimeMinutes',
      });
    }
  });

type NestedFixtureModel = z.infer<typeof NestedFixtureSchema>;

describe('applyZodSchema (nested objects and dynamic arrays)', () => {
  @Component({
    selector: 'app-nested-schema-host',
    template: `
      <zen-input id="nested-title" label="Title" [formField]="nestedForm.title" />
      <zen-input id="yield-label" label="Yield label" [formField]="nestedForm.unitConversions.yieldLabel" />
      <zen-input
        id="grams-per-portion"
        label="Grams per portion"
        type="number"
        [formField]="nestedForm.unitConversions.gramsPerPortion"
      />
      @for (ingredient of nestedForm.ingredients; track $index) {
        <zen-input [formField]="ingredient.customName" [id]="'ing-name-' + $index" [label]="'Ingredient ' + $index" />
        <zen-input
          type="number"
          [formField]="ingredient.quantity"
          [id]="'ing-qty-' + $index"
          [label]="'Quantity ' + $index"
        />
      }
    `,
    imports: [ZenInput, FormField],
  })
  class NestedHostComponent {
    readonly model = signal<NestedFixtureModel>({
      title: 'Tomato Soup',
      activeTimeMinutes: 10,
      totalTimeMinutes: 25,
      unitConversions: {
        yieldLabel: '2 bowls',
        gramsPerPortion: 350,
      },
      perPortionMacrosOverride: {
        kcal: 220,
        proteinG: 8,
      },
      optionalNutritionNote: {
        kcal: 150,
      },
      ingredients: [{ customName: 'Tomatoes', quantity: 500 }],
      steps: [{ label: 'Simmer', instruction: 'Cook gently.', timerSeconds: 300 }],
    });

    readonly nestedForm = form(this.model, schemaPath => applyZodSchema(schemaPath, NestedFixtureSchema));
  }

  async function setup() {
    await TestBed.configureTestingModule({ imports: [NestedHostComponent] }).compileComponents();
    const fixture = TestBed.createComponent(NestedHostComponent);
    await fixture.whenStable();
    return { fixture, host: fixture.componentInstance };
  }

  it('should register metadata on nested object fields including nullable nested fields', async () => {
    const { fixture, host } = await setup();

    expect(host.nestedForm.unitConversions.yieldLabel().metadata(MAX_LENGTH)?.()).toBe(120);
    expect(host.nestedForm.unitConversions.yieldLabel().metadata(MIN_LENGTH)?.()).toBe(1);
    expect(host.nestedForm.unitConversions.yieldLabel().hasMetadata(REQUIRED)).toBe(false);
    expect(host.nestedForm.unitConversions.gramsPerPortion().metadata(MIN_NUMBER)?.()).toBe(0);

    expect(host.nestedForm.perPortionMacrosOverride.kcal().hasMetadata(REQUIRED)).toBe(false);
    expect(host.nestedForm.perPortionMacrosOverride.kcal().metadata(MIN_NUMBER)?.()).toBe(0);
    expect(host.nestedForm.perPortionMacrosOverride.proteinG().metadata(REQUIRED)?.()).toBe(true);
    expect(host.nestedForm.optionalNutritionNote?.kcal().hasMetadata(REQUIRED)).toBe(false);
    expect(host.nestedForm.optionalNutritionNote?.kcal().metadata(MIN_NUMBER)?.()).toBe(0);

    const root: HTMLElement = fixture.nativeElement;
    const yieldInput = root.querySelector<HTMLInputElement>('#yield-label');
    expect(yieldInput?.getAttribute('maxlength')).toBe('120');
    const gramsInput = root.querySelector<HTMLInputElement>('#grams-per-portion');
    expect(gramsInput?.getAttribute('min')).toBe('0');
  });

  it('should register metadata and translated errors on dynamic array items via applyEach', async () => {
    const { fixture, host } = await setup();

    expect(host.nestedForm.ingredients[0].customName().metadata(REQUIRED)?.()).toBe(true);
    expect(host.nestedForm.ingredients[0].customName().metadata(MAX_LENGTH)?.()).toBe(160);
    expect(host.nestedForm.ingredients[0].quantity().metadata(REQUIRED)?.()).toBe(true);
    expect(host.nestedForm.ingredients[0].quantity().metadata(MIN_NUMBER)?.()).toBe(0);
    expect(host.nestedForm.steps[0].instruction().metadata(REQUIRED)?.()).toBe(true);
    expect(host.nestedForm.steps[0].instruction().metadata(MAX_LENGTH)?.()).toBe(600);
    expect(host.nestedForm.steps[0].label().metadata(MAX_LENGTH)?.()).toBe(80);
    expect(host.nestedForm.steps[0].timerSeconds().metadata(MIN_NUMBER)?.()).toBe(0);

    host.model.update(model => ({
      ...model,
      ingredients: [...model.ingredients, { customName: '', quantity: 0 }],
    }));
    await fixture.whenStable();

    expect(host.nestedForm.ingredients[1].customName().metadata(REQUIRED)?.()).toBe(true);
    expect(host.nestedForm.ingredients[1].customName().metadata(MAX_LENGTH)?.()).toBe(160);
    expect(
      host.nestedForm.ingredients[1]
        .customName()
        .errors()
        .map(e => e.message)
    ).toContain('This field is required');
    expect(
      host.nestedForm.ingredients[1]
        .quantity()
        .errors()
        .map(e => e.message)
    ).toContain('Value must be greater than 0');

    const root: HTMLElement = fixture.nativeElement;
    const secondNameInput = root.querySelector<HTMLInputElement>('#ing-name-1');
    expect(secondNameInput?.required).toBe(true);
    expect(secondNameInput?.getAttribute('maxlength')).toBe('160');
  });
});
