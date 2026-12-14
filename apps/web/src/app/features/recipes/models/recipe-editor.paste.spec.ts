import { parseIngredientLines } from './recipe-editor.paste';

describe('parseIngredientLines', () => {
  it('should parse a leading quantity with an English unit token', () => {
    const [row] = parseIngredientLines('400 g Tomatoes');

    expect(row?.quantity).toBe(400);
    expect(row?.unit).toBe('g');
    expect(row?.customName).toBe('Tomatoes');
  });

  it('should parse Polish unit tokens regardless of the UI language', () => {
    expect(parseIngredientLines('200 gramów mąki')[0]?.unit).toBe('g');
    expect(parseIngredientLines('1 łyżka oliwy')[0]?.unit).toBe('tbsp');
    expect(parseIngredientLines('2 szt. cebuli')[0]?.unit).toBe('pcs');
  });

  it('should match unit tokens case-insensitively', () => {
    const [row] = parseIngredientLines('2 SZT. Cebuli');

    expect(row?.unit).toBe('pcs');
    expect(row?.customName).toBe('Cebuli');
  });

  it('should parse a trailing quantity with a unit token', () => {
    const [row] = parseIngredientLines('Olive oil 10 ml');

    expect(row?.quantity).toBe(10);
    expect(row?.unit).toBe('ml');
    expect(row?.customName).toBe('Olive oil');
  });

  it('should read a decimal comma as the decimal separator', () => {
    expect(parseIngredientLines('0,5 ml Water')[0]?.quantity).toBe(0.5);
  });

  it('should fold an unmapped unit token into the ingredient name', () => {
    const [row] = parseIngredientLines('2 kg Flour');

    expect(row?.unit).toBe('pcs');
    expect(row?.quantity).toBe(2);
    expect(row?.customName).toBe('kg Flour');
  });

  it('should treat a plain line as one default-quantity item', () => {
    const [row] = parseIngredientLines('Fresh basil');

    expect(row?.quantity).toBe(1);
    expect(row?.unit).toBe('pcs');
    expect(row?.customName).toBe('Fresh basil');
  });

  it('should strip list bullets and skip blank lines', () => {
    const rows = parseIngredientLines('- 2 pcs Eggs\n\n   \n300 ml Water');

    expect(rows).toHaveLength(2);
    expect(rows[0]?.customName).toBe('Eggs');
    expect(rows[1]?.unit).toBe('ml');
  });

  it('should give every parsed row the default editable fields', () => {
    const [row] = parseIngredientLines('400 g Tomatoes');

    expect(row?.id).toMatch(/^ing-/);
    expect(row?.productId).toBe('');
    expect(row?.aisle).toBe('other');
    expect(row?.optional).toBe(false);
    expect(row?.isStaple).toBe(false);
    expect(row?.notes).toBe('');
  });
});
