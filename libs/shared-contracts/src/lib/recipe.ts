import { z } from 'zod';

import { MacroProfileSchema, UnitConversionsSchema } from './nutrition';
import { IngredientUnitSchema, SupermarketAisleSchema } from './units';

export const RecipeOriginTypeSchema = z.enum(['original', 'imported']);
export type RecipeOriginType = z.infer<typeof RecipeOriginTypeSchema>;

export const RecipeIngredientSchema = z
  .object({
    id: z.string().trim().min(1),
    productId: z.string().uuid().optional(),
    customName: z.string().trim().min(1).max(160).optional(),
    quantity: z.number().positive(),
    unit: IngredientUnitSchema,
    aisle: SupermarketAisleSchema.default('other'),
    optional: z.boolean().default(false),
    macrosPer100: MacroProfileSchema.optional(),
    notes: z.string().trim().max(240).optional(),
  })
  .refine(item => Boolean(item.productId) || Boolean(item.customName), {
    message: 'Ingredient requires either productId or customName',
  });
export type RecipeIngredient = z.infer<typeof RecipeIngredientSchema>;

export const RecipeMicroStepSchema = z.object({
  id: z.string().trim().min(1),
  order: z.number().int().nonnegative(),
  instruction: z.string().trim().min(1).max(600),
  timerSeconds: z.number().int().positive().optional(),
  isBackground: z.boolean().default(false),
  dependsOnStepId: z.string().trim().min(1).optional(),
  ingredientIds: z.array(z.string().trim().min(1)).default([]),
});
export type RecipeMicroStep = z.infer<typeof RecipeMicroStepSchema>;

export const RecipeStepsSchema = z
  .array(RecipeMicroStepSchema)
  .min(1)
  .superRefine((steps, ctx) => {
    const seenIds = new Set<string>();
    for (const step of steps) {
      if (seenIds.has(step.id)) {
        ctx.addIssue({
          code: 'custom',
          message: `Duplicate micro-step id "${step.id}"`,
        });
      }
      if (step.dependsOnStepId && !seenIds.has(step.dependsOnStepId)) {
        ctx.addIssue({
          code: 'custom',
          message: `Step "${step.id}" depends on unknown or later step "${step.dependsOnStepId}"`,
        });
      }
      seenIds.add(step.id);
    }
  });

export const CreateRecipeSchema = z
  .object({
    title: z.string().trim().min(1).max(180),
    sourceType: RecipeOriginTypeSchema,
    sourceUrl: z.string().url().optional(),
    isPublic: z.boolean().default(false),
    activeTimeMinutes: z.number().int().nonnegative(),
    totalTimeMinutes: z.number().int().nonnegative(),
    baseServings: z.number().positive(),
    equipment: z.array(z.string().trim().min(1).max(80)).default([]),
    familyNote: z.string().trim().max(1000).optional(),
    unitConversions: UnitConversionsSchema.default({}),
    perPortionMacrosOverride: MacroProfileSchema.optional(),
    ingredients: z.array(RecipeIngredientSchema).min(1),
    steps: RecipeStepsSchema,
  })
  .superRefine((recipe, ctx) => {
    if (recipe.sourceType === 'imported' && recipe.isPublic) {
      ctx.addIssue({
        code: 'custom',
        path: ['isPublic'],
        message: 'Imported recipes are strictly private and cannot be published',
      });
    }
    if (recipe.totalTimeMinutes < recipe.activeTimeMinutes) {
      ctx.addIssue({
        code: 'custom',
        path: ['totalTimeMinutes'],
        message: 'totalTimeMinutes cannot be less than activeTimeMinutes',
      });
    }
    const ingredientIds = new Set(recipe.ingredients.map(i => i.id));
    for (const step of recipe.steps) {
      for (const ingId of step.ingredientIds) {
        if (!ingredientIds.has(ingId)) {
          ctx.addIssue({
            code: 'custom',
            path: ['steps'],
            message: `Step "${step.id}" references missing ingredientId "${ingId}"`,
          });
        }
      }
    }
  });
export type CreateRecipeInput = z.infer<typeof CreateRecipeSchema>;
