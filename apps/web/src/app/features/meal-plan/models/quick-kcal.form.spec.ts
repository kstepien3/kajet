import {
  createQuickKcalFormSchema,
  createQuickMacrosFormSchema,
  entryToQuickMacrosModel,
  quickMacrosModelToMacros,
} from './quick-kcal.form';

describe('quick-kcal.form', () => {
  describe('createQuickKcalFormSchema', () => {
    const schema = createQuickKcalFormSchema();

    it('should accept a complete manual Quick Kcal entry', () => {
      const result = schema.safeParse({
        name: 'Protein bar',
        kcal: 210,
        proteinG: 20,
        carbsG: 18,
        fatG: 7,
        slot: 'snack_other',
        saveQuickAsProduct: true,
      });

      expect(result.success).toBe(true);
    });

    it('should reject a blank name', () => {
      const result = schema.safeParse({
        name: '   ',
        kcal: 210,
        proteinG: 20,
        carbsG: 18,
        fatG: 7,
        slot: 'snack_other',
        saveQuickAsProduct: false,
      });

      expect(result.success).toBe(false);
    });

    it('should reject negative macros and missing values', () => {
      const result = schema.safeParse({
        name: 'Latte',
        kcal: -5,
        proteinG: null,
        carbsG: 18,
        fatG: 5,
        slot: 'snack_other',
        saveQuickAsProduct: false,
      });

      expect(result.success).toBe(false);
    });

    it('should reject an unknown slot', () => {
      const result = schema.safeParse({
        name: 'Latte',
        kcal: 135,
        proteinG: 3,
        carbsG: 18,
        fatG: 5,
        slot: 'brunch',
        saveQuickAsProduct: false,
      });

      expect(result.success).toBe(false);
    });
  });

  describe('createQuickMacrosFormSchema', () => {
    const schema = createQuickMacrosFormSchema();

    it('should accept four non-negative macro values', () => {
      expect(schema.safeParse({ kcal: 0, proteinG: 1.5, carbsG: 2, fatG: 0 }).success).toBe(true);
    });

    it('should reject a negative macro value', () => {
      expect(schema.safeParse({ kcal: 10, proteinG: -1, carbsG: 2, fatG: 0 }).success).toBe(false);
    });
  });

  describe('quick macro mapping helpers', () => {
    it('should map a validated form model onto the quickMacros profile', () => {
      const macros = quickMacrosModelToMacros({ kcal: 210, proteinG: 20, carbsG: 18, fatG: 7 });

      expect(macros).toEqual({ kcal: 210, proteinG: 20, carbsG: 18, fatG: 7 });
    });

    it('should seed the edit model from an entrys quickMacros snapshot', () => {
      const model = entryToQuickMacrosModel({
        quickMacros: { kcal: 135.4, proteinG: 3, carbsG: 18, fatG: 5 },
      });

      expect(model).toEqual({ kcal: 135.4, proteinG: 3, carbsG: 18, fatG: 5 });
    });

    it('should fall back to zeroed fields when the entry carries no quickMacros', () => {
      const model = entryToQuickMacrosModel({ quickMacros: null });

      expect(model).toEqual({ kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 });
    });
  });
});
