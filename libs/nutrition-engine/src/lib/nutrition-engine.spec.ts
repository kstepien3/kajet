import { describe, expect, it } from 'vitest';

import {
  aggregateShoppingIngredients,
  calculateDailyMacros,
  calculateMacrosFromPer100,
  calculateRecipeMealMacros,
  calculateRecipePerPortionMacros,
  convertEatAmount,
  extractMentionedIngredientIds,
  formatConvertedEatAmount,
  formatStepMentionToken,
  getDirectEatStep,
  getEatStepIncrement,
  getStepAmountIncrement,
  parseMentionQuantity,
  parseStepTextSegments,
  resolveEatPortionMultiplier,
  roundToHalfStep,
  scaleIngredientsForCookPortions,
  stripDeletedIngredientMentions,
  sumMacros,
} from '../index.js';

describe('nutrition-engine', () => {
  it('should round cook portions to 0.5 steps clamped at a 0.5 minimum', () => {
    expect(roundToHalfStep(1.26)).toBe(1.5);
    expect(roundToHalfStep(0.2)).toBe(0.5);
    expect(roundToHalfStep(0)).toBe(0.5);
    expect(roundToHalfStep(-2)).toBe(0.5);
    expect(() => roundToHalfStep(Number.NaN)).toThrow(RangeError);
  });

  it('should expose the direct stepper step per Eat Unit', () => {
    expect(getDirectEatStep('portion')).toBe(0.5);
    expect(getDirectEatStep('piece')).toBe(1);
    expect(getDirectEatStep('g')).toBe(50);
    expect(getDirectEatStep('ml')).toBe(50);
  });

  it('should convert eat amounts between units through recipe portions', () => {
    const conversions = {
      piecesPerPortion: 2,
      gramsPerPortion: 180,
      gramsPerPiece: 90,
      mlPerPortion: 250,
    };

    expect(convertEatAmount(2, 'piece', 'g', conversions)).toBe(180);
    expect(convertEatAmount(360, 'g', 'portion', conversions)).toBe(2);
    expect(convertEatAmount(1.5, 'portion', 'piece', conversions)).toBe(3);
    expect(convertEatAmount(500, 'ml', 'portion', conversions)).toBe(2);
    expect(convertEatAmount(90, 'g', 'piece', { gramsPerPortion: 180, gramsPerPiece: 90 })).toBe(1);
    expect(convertEatAmount(1, 'g', 'ml', conversions)).toBe(1.39);
    expect(convertEatAmount(250, 'portion', 'portion', {})).toBe(250);
  });

  it('should return null when eat amount conversion metadata is missing', () => {
    expect(convertEatAmount(2, 'piece', 'g', {})).toBeNull();
    expect(convertEatAmount(360, 'g', 'portion', {})).toBeNull();
    expect(() => convertEatAmount(-1, 'g', 'portion', { gramsPerPortion: 180 })).toThrow(RangeError);
  });

  it('should sum daily macros zeroing eatingOut and null-macro entries', () => {
    const totals = calculateDailyMacros([
      { macros: { kcal: 320, proteinG: 8.5, carbsG: 34, fatG: 16.5 } },
      { macros: { kcal: 434, proteinG: 32, carbsG: 46, fatG: 13.2 } },
    ]);
    expect(totals).toEqual({ kcal: 754, proteinG: 40.5, carbsG: 80, fatG: 29.7 });

    const withSkips = calculateDailyMacros([
      { macros: { kcal: 320, proteinG: 8.5, carbsG: 34, fatG: 16.5 } },
      { eatingOut: true, macros: { kcal: 900, proteinG: 40, carbsG: 90, fatG: 40 } },
      { macros: null },
    ]);
    expect(withSkips).toEqual({ kcal: 320, proteinG: 8.5, carbsG: 34, fatG: 16.5 });

    expect(calculateDailyMacros([])).toEqual({ kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 });
    expect(calculateDailyMacros([{ macros: { kcal: Number.NaN, proteinG: 5, carbsG: 10, fatG: 2 } }])).toEqual({
      kcal: 0,
      proteinG: 5,
      carbsG: 10,
      fatG: 2,
    });
  });

  it('should scale recipe ingredients by cookPortions / baseServings', () => {
    const scaled = scaleIngredientsForCookPortions(
      [
        {
          id: '1',
          name: 'Oats',
          quantity: 100,
          unit: 'g',
          aisle: 'dry_goods',
        },
      ],
      2,
      2.5
    );

    expect(scaled[0]?.scaledQuantity).toBe(125);
  });

  it('should convert piece, g, and ml Eat Portions to recipe portion multipliers', () => {
    const conversions = {
      piecesPerPortion: 2,
      gramsPerPortion: 180,
      gramsPerPiece: 90,
      mlPerPortion: 250,
    };

    expect(resolveEatPortionMultiplier(1.5, 'portion', conversions)).toBe(1.5);
    expect(resolveEatPortionMultiplier(3, 'piece', conversions)).toBe(1.5);
    expect(resolveEatPortionMultiplier(90, 'g', conversions)).toBe(0.5);
    expect(resolveEatPortionMultiplier(500, 'ml', conversions)).toBe(2);
  });

  it('should calculate personal macros separately from household cookPortions', () => {
    // Example: user eats 2 out of 8 puff pastry pinwheels (2 pcs = 1 portion)
    const macros = calculateRecipeMealMacros({ kcal: 320, proteinG: 8.5, carbsG: 34, fatG: 16.5 }, 2, 'piece', {
      piecesPerPortion: 2,
    });

    expect(macros).toEqual({
      kcal: 320,
      proteinG: 8.5,
      carbsG: 34,
      fatG: 16.5,
    });
  });

  it('should compute compound meal component macros and daily sum', () => {
    const stew = calculateMacrosFromPer100({ kcal: 140, proteinG: 14, carbsG: 6, fatG: 6.5 }, 200);
    const potatoes = calculateMacrosFromPer100({ kcal: 77, proteinG: 2, carbsG: 17, fatG: 0.1 }, 200);

    expect(sumMacros([stew, potatoes])).toEqual({
      kcal: 434,
      proteinG: 32,
      carbsG: 46,
      fatG: 13.2,
    });
  });

  it('should aggregate shopping ingredients across members and exclude eatingOut', () => {
    const list = aggregateShoppingIngredients([
      {
        memberId: 'member-1',
        eatingOut: false,
        baseServings: 2,
        cookPortions: 3,
        ingredients: [
          {
            id: 'i1',
            productId: 'prod-milk',
            name: 'Milk',
            quantity: 200,
            unit: 'ml',
            aisle: 'dairy',
          },
        ],
      },
      {
        memberId: 'member-2',
        eatingOut: false,
        baseServings: 1,
        cookPortions: 1,
        ingredients: [
          {
            id: 'i2',
            productId: 'prod-milk',
            name: 'Milk',
            quantity: 100,
            unit: 'ml',
            aisle: 'dairy',
          },
        ],
      },
      {
        memberId: 'member-3',
        eatingOut: true,
        baseServings: 1,
        cookPortions: 2,
        ingredients: [
          {
            id: 'i3',
            productId: 'prod-milk',
            name: 'Milk',
            quantity: 500,
            unit: 'ml',
            aisle: 'dairy',
          },
        ],
      },
    ]);

    expect(list).toEqual([
      {
        key: 'product:prod-milk|ml',
        productId: 'prod-milk',
        name: 'Milk',
        quantity: 400,
        unit: 'ml',
        aisle: 'dairy',
        memberIds: ['member-1', 'member-2'],
      },
    ]);
  });

  it('should calculate per-portion macros from ingredients including tbsp/tsp/pcs approximations', () => {
    const macros = calculateRecipePerPortionMacros(
      [
        {
          quantity: 100,
          unit: 'g',
          macrosPer100: { kcal: 380, proteinG: 13, carbsG: 66, fatG: 7 },
        },
        {
          quantity: 200,
          unit: 'ml',
          macrosPer100: { kcal: 50, proteinG: 3.3, carbsG: 4.8, fatG: 2 },
        },
        {
          quantity: 1,
          unit: 'tbsp',
          macrosPer100: { kcal: 900, proteinG: 0, carbsG: 0, fatG: 100 },
        },
        {
          quantity: 1,
          unit: 'tsp',
          macrosPer100: { kcal: 300, proteinG: 0, carbsG: 80, fatG: 0 },
        },
        {
          quantity: 2,
          unit: 'pcs',
          gramsPerPiece: 50,
          macrosPer100: { kcal: 150, proteinG: 12, carbsG: 1, fatG: 11 },
        },
        {
          quantity: 1,
          unit: 'pinch',
        },
      ],
      2
    );

    expect(macros).toEqual({
      kcal: 390,
      proteinG: 15.8,
      carbsG: 40.3,
      fatG: 18.5,
    });
  });

  it('should return null when required ingredient macro data is incomplete', () => {
    const missingMacros = calculateRecipePerPortionMacros([{ quantity: 100, unit: 'g' }], 1);
    expect(missingMacros).toBeNull();

    const missingPieceWeight = calculateRecipePerPortionMacros(
      [
        {
          quantity: 2,
          unit: 'pcs',
          macrosPer100: { kcal: 52, proteinG: 0.3, carbsG: 14, fatG: 0.2 },
        },
      ],
      1
    );
    expect(missingPieceWeight).toBeNull();
  });

  it('should format converted eat amounts and compute portion-space step increments', () => {
    const conversions = {
      yieldLabel: '1 tray (8 pcs)',
      piecesPerPortion: 2,
      gramsPerPiece: 90,
      gramsPerPortion: 180,
      mlPerPortion: 250,
    };

    expect(formatConvertedEatAmount(1.5, 'portion', conversions)).toBe('1.5 por.');
    expect(formatConvertedEatAmount(1.5, 'piece', conversions)).toBe('3 pcs');
    expect(formatConvertedEatAmount(1.5, 'g', conversions)).toBe('270 g');
    expect(formatConvertedEatAmount(1.5, 'ml', conversions)).toBe('375 ml');
    expect(formatConvertedEatAmount(1.5, 'g', {})).toBe('1.5 por.');
    expect(formatConvertedEatAmount(1.5, 'piece', conversions, { piece: 'szt.' })).toBe('3 szt.');
    expect(formatConvertedEatAmount(1.5, 'g', {}, { portion: 'porcja' })).toBe('1.5 porcja');

    expect(getEatStepIncrement('portion', conversions)).toBe(0.5);
    expect(getEatStepIncrement('piece', conversions)).toBe(0.5);
    expect(getEatStepIncrement('g', { gramsPerPortion: 200 })).toBe(0.25);
    expect(getEatStepIncrement('ml', { mlPerPortion: 250 })).toBe(0.2);
    expect(getEatStepIncrement('g', {})).toBe(0.5);
  });

  it('should extract, format, and scale step ingredient mention tokens across units', () => {
    const stepText = 'Cut @{ing:ing-1|80} and @{ing:ing-2} in half, then reserve @{ing:ing-1|20}.';
    expect(extractMentionedIngredientIds(stepText)).toEqual(['ing-1', 'ing-2']);

    expect(formatStepMentionToken('ing-1')).toBe('@{ing:ing-1}');
    expect(formatStepMentionToken('ing-1', 80)).toBe('@{ing:ing-1|80}');

    expect(getStepAmountIncrement('g')).toBe(10);
    expect(getStepAmountIncrement('ml')).toBe(10);
    expect(getStepAmountIncrement('pcs')).toBe(0.5);
    expect(getStepAmountIncrement('tbsp')).toBe(0.5);

    const segments = parseStepTextSegments(
      stepText,
      [
        { id: 'ing-1', name: 'Onion', unit: 'g' },
        { id: 'ing-2', name: 'Apple', unit: 'pcs', unitLabel: 'szt.' },
      ],
      2
    );

    expect(segments).toEqual([
      { kind: 'text', text: 'Cut ' },
      {
        kind: 'mention',
        ingredientId: 'ing-1',
        name: 'Onion',
        unit: 'g',
        rawQuantity: 80,
        scaledQuantity: 160,
        text: '160 g Onion',
        resolved: true,
      },
      { kind: 'text', text: ' and ' },
      {
        kind: 'mention',
        ingredientId: 'ing-2',
        name: 'Apple',
        unit: 'pcs',
        rawQuantity: null,
        scaledQuantity: null,
        text: 'Apple',
        resolved: true,
      },
      { kind: 'text', text: ' in half, then reserve ' },
      {
        kind: 'mention',
        ingredientId: 'ing-1',
        name: 'Onion',
        unit: 'g',
        rawQuantity: 20,
        scaledQuantity: 40,
        text: '40 g Onion',
        resolved: true,
      },
      { kind: 'text', text: '.' },
    ]);

    expect(stripDeletedIngredientMentions(stepText, 'ing-1', 'Onion', 'g')).toBe(
      'Cut 80 g Onion and @{ing:ing-2} in half, then reserve 20 g Onion.'
    );
  });

  it('should parse mention quantities keeping only positive finite numbers', () => {
    expect(parseMentionQuantity('80')).toBe(80);
    expect(parseMentionQuantity('2.5')).toBe(2.5);
    expect(parseMentionQuantity('0')).toBeNull();
    expect(parseMentionQuantity('-5')).toBeNull();
    expect(parseMentionQuantity('abc')).toBeNull();
    expect(parseMentionQuantity('')).toBeNull();
    expect(parseMentionQuantity(null)).toBeNull();
    expect(parseMentionQuantity(undefined)).toBeNull();
    expect(parseMentionQuantity(0)).toBeNull();
    expect(parseMentionQuantity(Number.NaN)).toBeNull();
    expect(parseMentionQuantity(12.75)).toBe(12.75);
  });

  it('should keep mention parsing re-entrant across interleaved calls', () => {
    const stepText = 'Add @{ing:ing-1|80} then @{ing:ing-2}.';
    const ingredients = [
      { id: 'ing-1', name: 'Onion', unit: 'g' as const },
      { id: 'ing-2', name: 'Apple', unit: 'pcs' as const },
    ];

    const first = parseStepTextSegments(stepText, ingredients, 1);
    const ids = extractMentionedIngredientIds(stepText);
    const second = parseStepTextSegments(stepText, ingredients, 2);

    expect(first[1]).toMatchObject({ ingredientId: 'ing-1', rawQuantity: 80, scaledQuantity: 80 });
    expect(ids).toEqual(['ing-1', 'ing-2']);
    expect(second[1]).toMatchObject({ ingredientId: 'ing-1', rawQuantity: 80, scaledQuantity: 160 });
    expect(extractMentionedIngredientIds(stepText)).toEqual(['ing-1', 'ing-2']);
  });
});
