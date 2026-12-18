import { describe, expect, it } from 'vitest';

import { availableEatUnits, calculateDailyMacros, convertEatAmount, getDirectEatStep } from '../index.js';

describe('daily-macros', () => {
  const conversions = {
    piecesPerPortion: 2,
    gramsPerPortion: 180,
    gramsPerPiece: 90,
    mlPerPortion: 250,
  };

  it('should expose the direct stepper step per Eat Unit', () => {
    expect(getDirectEatStep('portion')).toBe(0.5);
    expect(getDirectEatStep('piece')).toBe(1);
    expect(getDirectEatStep('g')).toBe(50);
    expect(getDirectEatStep('ml')).toBe(50);
  });

  it('should convert eat amounts between units through recipe portions', () => {
    expect(convertEatAmount(2, 'piece', 'g', conversions)).toBe(200);
    expect(convertEatAmount(360, 'g', 'portion', conversions)).toBe(2);
    expect(convertEatAmount(1.5, 'portion', 'piece', conversions)).toBe(3);
    expect(convertEatAmount(500, 'ml', 'portion', conversions)).toBe(2);
    expect(convertEatAmount(90, 'g', 'piece', { gramsPerPortion: 180, gramsPerPiece: 90 })).toBe(1);
    expect(convertEatAmount(250, 'portion', 'portion', {})).toBe(250);
  });

  it('should snap converted eat amounts to the closest valid step of the target unit', () => {
    // 2 pieces = 180 g, off the 50 g grid: the closest valid step is 200 g.
    expect(convertEatAmount(2, 'piece', 'g', conversions)).toBe(200);
    // 130 g = 180.56 ml: closest valid 50 ml step is 200 ml (not 150 ml).
    expect(convertEatAmount(130, 'g', 'ml', conversions)).toBe(200);
    // 75 g = 0.417 portions: closest valid 0.5 portion step is 0.5.
    expect(convertEatAmount(75, 'g', 'portion', conversions)).toBe(0.5);
    // 1 g = 1.39 ml: below the 50 ml floor, so it lifts to one step and never becomes 0.
    expect(convertEatAmount(1, 'g', 'ml', conversions)).toBe(50);
    // 0.4 portions = 0.8 pieces: the 1-piece floor applies.
    expect(convertEatAmount(0.4, 'portion', 'piece', conversions)).toBe(1);
  });

  it('should list the eat units a recipe defines conversions for', () => {
    expect(availableEatUnits({})).toEqual(['portion']);
    expect(availableEatUnits({ gramsPerPortion: 180 })).toEqual(['portion', 'g']);
    expect(availableEatUnits({ mlPerPortion: 250 })).toEqual(['portion', 'ml']);
    expect(availableEatUnits({ piecesPerPortion: 2 })).toEqual(['portion', 'piece']);
    // gramsPerPiece alone cannot resolve pieces, so no piece unit.
    expect(availableEatUnits({ gramsPerPiece: 90 })).toEqual(['portion']);
    expect(availableEatUnits({ gramsPerPiece: 90, gramsPerPortion: 180, mlPerPortion: 250 })).toEqual([
      'portion',
      'piece',
      'g',
      'ml',
    ]);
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
});
