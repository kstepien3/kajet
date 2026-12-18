import type { CompoundMealComponent, ProductResponse } from '@kajet/shared-contracts';

import { createMockRecipe } from '@/features/recipes/testing/mock-recipe';

import { createMockCompoundEntry } from '../testing/mock-meal-plan-entry';
import {
  applyProductToRow,
  applyRecipeToRow,
  componentToFormRow,
  createCompoundMealBuilderSchema,
  createEmptyBuilderModel,
  createEmptyComponentRow,
  deriveCompoundCustomLabel,
  entryToBuilderModel,
  toCompoundComponents,
  withComponentSource,
} from './compound-meal.form';
import { macrosPer100gFromRecipe } from './compound-meal.macros';
import type { CompoundComponentFormRow, CompoundMealBuilderFormModel } from './compound-meal.types';

function createMockProduct(overrides: Partial<ProductResponse> = {}): ProductResponse {
  return {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Greek yogurt',
    brand: 'Falum',
    aisle: 'dairy',
    source: 'personal',
    defaultUnit: 'g',
    gramsPerPiece: null,
    macrosPer100g: { kcal: 66, proteinG: 4, carbsG: 6, fatG: 2 },
    ...overrides,
  };
}

function rowWith(overrides: Partial<CompoundComponentFormRow> = {}): CompoundComponentFormRow {
  return { ...createEmptyComponentRow(), ...overrides };
}

function validate(model: CompoundMealBuilderFormModel) {
  return createCompoundMealBuilderSchema().safeParse(model);
}

describe('compound-meal form model', () => {
  describe('macrosPer100gFromRecipe', () => {
    it('should scale cached per-portion macros by 100 / gramsPerPortion', () => {
      const recipe = createMockRecipe({
        cachedPerPortionMacros: { kcal: 390, proteinG: 22, carbsG: 26, fatG: 21 },
        unitConversions: { gramsPerPortion: 340 },
      });

      expect(macrosPer100gFromRecipe(recipe)).toEqual({
        kcal: 390 * (100 / 340),
        proteinG: 22 * (100 / 340),
        carbsG: 26 * (100 / 340),
        fatG: 21 * (100 / 340),
      });
    });

    it('should return null when cached macros or gramsPerPortion are missing', () => {
      const noMacros = createMockRecipe({ cachedPerPortionMacros: null });
      const noGrams = createMockRecipe({
        cachedPerPortionMacros: { kcal: 10, proteinG: 1, carbsG: 1, fatG: 1 },
        unitConversions: {},
      });

      expect(macrosPer100gFromRecipe(noMacros)).toBeNull();
      expect(macrosPer100gFromRecipe(noGrams)).toBeNull();
    });
  });

  describe('row prefill', () => {
    it('should prefill label and rounded macros when a Recipe is picked', () => {
      const recipe = createMockRecipe({
        title: 'Shakshuka with Feta',
        cachedPerPortionMacros: { kcal: 390, proteinG: 22, carbsG: 26, fatG: 21 },
        unitConversions: { gramsPerPortion: 340 },
      });

      const row = applyRecipeToRow(rowWith({ eatGrams: 200, stepGrams: 50 }), recipe);

      expect(row.source).toBe('recipe');
      expect(row.sourceId).toBe(recipe.id);
      expect(row.label).toBe('Shakshuka with Feta');
      // Per-100g snapshot rounded for input friendliness: 390 * 100/340 ≈ 114.7 → 115.
      expect(row.macrosKcal).toBe(115);
      expect(row.macrosProteinG).toBe(6.5);
      expect(row.eatGrams).toBe(200);
      expect(row.stepGrams).toBe(50);
    });

    it('should leave macros empty (helper-hint territory) when the Recipe lacks gramsPerPortion', () => {
      const recipe = createMockRecipe({
        cachedPerPortionMacros: { kcal: 100, proteinG: 5, carbsG: 5, fatG: 5 },
        unitConversions: {},
      });

      const row = applyRecipeToRow(rowWith(), recipe);

      expect(row.sourceId).toBe(recipe.id);
      expect(row.macrosKcal).toBeNull();
      expect(row.macrosProteinG).toBeNull();
    });

    it('should prefill name, brand, macros and aisle when a Product is picked', () => {
      const row = applyProductToRow(rowWith(), createMockProduct());

      expect(row.source).toBe('product');
      expect(row.sourceId).toBe('22222222-2222-4222-8222-222222222222');
      expect(row.label).toBe('Greek yogurt (Falum)');
      expect(row.aisle).toBe('dairy');
      expect(row.macrosKcal).toBe(66);
      expect(row.macrosFatG).toBe(2);
    });

    it('should clear link, label, macros and aisle on source switch but keep grams and step', () => {
      const product = createMockProduct();
      const linked = applyProductToRow(rowWith({ eatGrams: 180, stepGrams: 50 }), product);

      const switched = withComponentSource(linked, 'adhoc');

      expect(switched).toMatchObject({
        source: 'adhoc',
        sourceId: '',
        label: '',
        aisle: 'other',
        eatGrams: 180,
        stepGrams: 50,
        macrosKcal: null,
        macrosProteinG: null,
      });
    });
  });

  describe('edit-mode prepopulation', () => {
    it('should map stored components back to rows with their link source', () => {
      const entry = createMockCompoundEntry();
      const model = entryToBuilderModel(entry);

      expect(model.customLabel).toBe('Beef goulash with sides');
      expect(model.components).toHaveLength(3);
      expect(model.components[0]).toMatchObject({
        id: 'comp-goulash',
        source: 'adhoc',
        label: 'Beef goulash',
        eatGrams: 200,
        stepGrams: 50,
        aisle: 'meat_fish',
        macrosKcal: 170,
      });
    });

    it('should derive recipe/product sources from the component link', () => {
      const recipeLinked: CompoundMealComponent = {
        id: 'comp-1',
        recipeId: '11111111-1111-4111-8111-111111111111',
        label: 'Goulash',
        eatGrams: 200,
        stepGrams: 25,
      };
      const productLinked: CompoundMealComponent = {
        id: 'comp-2',
        productId: '22222222-2222-4222-8222-222222222222',
        label: 'Yogurt',
        eatGrams: 150,
        stepGrams: 25,
        macrosPer100g: { kcal: 66, proteinG: 4, carbsG: 6, fatG: 2 },
      };

      expect(componentToFormRow(recipeLinked)).toMatchObject({ source: 'recipe', sourceId: recipeLinked.recipeId });
      expect(componentToFormRow(productLinked)).toMatchObject({ source: 'product', sourceId: productLinked.productId });
    });
  });

  describe('deriveCompoundCustomLabel', () => {
    it('should join component labels, fall back when unnamed, and truncate at 180 characters', () => {
      expect(deriveCompoundCustomLabel([{ label: 'Goulash' }, { label: 'Potatoes' }], 'Compound meal')).toBe(
        'Goulash · Potatoes'
      );
      expect(deriveCompoundCustomLabel([{ label: '  ' }, { label: '' }], 'Compound meal')).toBe('Compound meal');

      const long = deriveCompoundCustomLabel([{ label: 'x'.repeat(200) }], 'Compound meal');
      expect(long.length).toBe(180);
      expect(long.endsWith('…')).toBe(true);
    });
  });

  describe('toCompoundComponents', () => {
    it('should map rows to contract components, omitting absent optionals', () => {
      const model: CompoundMealBuilderFormModel = {
        customLabel: 'Dinner',
        components: [
          rowWith({
            source: 'recipe',
            sourceId: '11111111-1111-4111-8111-111111111111',
            label: '  Goulash  ',
            eatGrams: 200,
          }),
          rowWith({
            source: 'product',
            sourceId: '22222222-2222-4222-8222-222222222222',
            label: 'Yogurt',
            eatGrams: 150,
            macrosKcal: 66,
            macrosProteinG: 4,
            macrosCarbsG: 6,
            macrosFatG: 2,
          }),
        ],
      };

      expect(toCompoundComponents(model)).toEqual([
        {
          id: model.components[0].id,
          label: 'Goulash',
          eatGrams: 200,
          stepGrams: 25,
          aisle: 'other',
          recipeId: '11111111-1111-4111-8111-111111111111',
        },
        {
          id: model.components[1].id,
          label: 'Yogurt',
          eatGrams: 150,
          stepGrams: 25,
          aisle: 'other',
          productId: '22222222-2222-4222-8222-222222222222',
          macrosPer100g: { kcal: 66, proteinG: 4, carbsG: 6, fatG: 2 },
        },
      ]);
    });
  });

  describe('builder schema (shared-contracts components over the UI model)', () => {
    it('should accept an ad-hoc component with macros and no links', () => {
      const model: CompoundMealBuilderFormModel = {
        customLabel: '',
        components: [
          rowWith({
            label: "Grandma's dressing",
            eatGrams: 120,
            stepGrams: 50,
            macrosKcal: 150,
            macrosProteinG: 1,
            macrosCarbsG: 8,
            macrosFatG: 12,
          }),
        ],
      };

      const result = validate(model);
      expect(result.success).toBe(true);
    });

    it('should reject an ad-hoc component without macros (link-or-macros refine)', () => {
      const model: CompoundMealBuilderFormModel = {
        customLabel: '',
        components: [rowWith({ label: 'Something ad-hoc', eatGrams: 100 })],
      };

      const result = validate(model);
      expect(result.success).toBe(false);
      expect(JSON.stringify(result.error?.issues)).toContain(
        'Compound meal component requires recipeId, productId, or macrosPer100g'
      );
    });

    it('should accept a recipe-linked component without macros (server resolves live)', () => {
      const model: CompoundMealBuilderFormModel = {
        customLabel: '',
        components: [
          rowWith({
            source: 'recipe',
            sourceId: '11111111-1111-4111-8111-111111111111',
            label: 'Goulash',
            eatGrams: 200,
          }),
        ],
      };

      expect(validate(model).success).toBe(true);
    });

    it('should reject blank labels, non-positive grams, and an empty component list', () => {
      const blankLabel = validate({
        customLabel: '',
        components: [rowWith({ label: '   ', eatGrams: 100, macrosKcal: 10 })],
      });
      expect(blankLabel.success).toBe(false);

      const zeroGrams = validate({
        customLabel: '',
        components: [rowWith({ label: 'X', eatGrams: null, macrosKcal: 10 })],
      });
      expect(zeroGrams.success).toBe(false);

      const emptyList = validate({ customLabel: '', components: [] });
      expect(emptyList.success).toBe(false);
    });

    it('should reject stepGrams outside the 25 | 50 union', () => {
      const model = {
        customLabel: '',
        components: [
          rowWith({
            label: 'X',
            eatGrams: 100,
            stepGrams: 30 as CompoundComponentFormRow['stepGrams'],
            macrosKcal: 10,
          }),
        ],
      } satisfies CompoundMealBuilderFormModel;

      expect(validate(model).success).toBe(false);
    });

    it('should keep a partially typed macro profile invalid at the missing fields', () => {
      const model: CompoundMealBuilderFormModel = {
        customLabel: '',
        components: [rowWith({ label: 'Partial', eatGrams: 100, macrosKcal: 150 })],
      };

      const result = validate(model);
      expect(result.success).toBe(false);
      // The null holes stay visible on macrosPer100g so the UI can flag exact fields.
      expect(JSON.stringify(result.error?.issues)).toContain('proteinG');
    });

    it('should start from a model with exactly one ad-hoc row', () => {
      const model = createEmptyBuilderModel();
      expect(model.components).toHaveLength(1);
      expect(model.components[0]).toMatchObject({ source: 'adhoc', stepGrams: 25, eatGrams: 100 });
    });
  });
});
