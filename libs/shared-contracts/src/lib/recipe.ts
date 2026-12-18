import { z } from 'zod';

import { MealSlotSchema } from './meal-plan';
import { MacroProfileSchema, UnitConversionsSchema } from './nutrition';
import { EatUnitSchema, IngredientUnitSchema, LanguageSchema, SupermarketAisleSchema } from './units';
import { HttpUrlInputSchema, HttpUrlSchema } from './url';

export const RecipeOriginTypeSchema = z.enum(['original', 'imported']);
export type RecipeOriginType = z.infer<typeof RecipeOriginTypeSchema>;

export const EquipmentTypeSchema = z.enum([
  'pan',
  'pot',
  'oven',
  'blender',
  'baking_sheet',
  'air_fryer',
  'food_processor',
  'knife_board',
  'bowl',
]);
export type EquipmentType = z.infer<typeof EquipmentTypeSchema>;

export const RecipeIngredientSchema = z
  .object({
    id: z.string().trim().min(1),
    productId: z.string().uuid().optional(),
    customName: z.string().trim().min(1).max(160).optional(),
    quantity: z.number().positive(),
    unit: IngredientUnitSchema,
    aisle: SupermarketAisleSchema.default('other'),
    optional: z.boolean().default(false),
    isStaple: z.boolean().default(false),
    macrosPer100: MacroProfileSchema.optional(),
    notes: z.string().trim().max(240).optional(),
  })
  .refine(item => Boolean(item.productId) || Boolean(item.customName), {
    message: 'Ingredient requires either productId or customName',
  });
export type RecipeIngredient = z.infer<typeof RecipeIngredientSchema>;

/**
 * Stable machine-readable codes for recipe save-time rejections (HTTP 400/403),
 * carried in the API error body's `code` field so clients can map them to
 * translated messages instead of surfacing raw server text.
 */
export const RECIPE_ERROR_CODES = {
  IMPORTED_RECIPE_PRIVATE: 'IMPORTED_RECIPE_PRIVATE',
  STEP_INGREDIENT_MISSING: 'STEP_INGREDIENT_MISSING',
  TOTAL_TIME_BELOW_ACTIVE: 'TOTAL_TIME_BELOW_ACTIVE',
} as const;

export type RecipeErrorCode = (typeof RECIPE_ERROR_CODES)[keyof typeof RECIPE_ERROR_CODES];

export const RecipeMicroStepSchema = z.object({
  id: z.string().trim().min(1),
  order: z.number().int().nonnegative(),
  label: z.string().trim().min(1).max(80).optional(),
  stepText: z.string().trim().min(1).max(1200),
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
    const stepById = new Map<string, RecipeMicroStep>();
    for (const step of steps) {
      if (stepById.has(step.id)) {
        ctx.addIssue({
          code: 'custom',
          message: `Duplicate micro-step id "${step.id}"`,
        });
      } else {
        stepById.set(step.id, step);
      }
    }

    for (const step of steps) {
      if (!step.dependsOnStepId) continue;
      const target = stepById.get(step.dependsOnStepId);
      if (!target || target.order >= step.order) {
        ctx.addIssue({
          code: 'custom',
          message: `Step "${step.id}" depends on unknown or later step "${step.dependsOnStepId}"`,
        });
      }
    }
  });

/** Minimal shape shared by the cross-field validators below. */
interface CrossFieldRecipe {
  sourceType?: RecipeOriginType;
  isPublic?: boolean;
  activeTimeMinutes?: number;
  totalTimeMinutes?: number;
  ingredients?: readonly { id: string }[];
  steps?: readonly { id: string; ingredientIds: readonly string[] }[];
}

function validateImportedPrivacy(recipe: CrossFieldRecipe, ctx: z.RefinementCtx): void {
  if (recipe.sourceType === 'imported' && recipe.isPublic === true) {
    ctx.addIssue({
      code: 'custom',
      path: ['isPublic'],
      message: 'Imported recipes are strictly private and cannot be published',
    });
  }
}

function validateTimeOrdering(recipe: CrossFieldRecipe, ctx: z.RefinementCtx): void {
  if (
    recipe.totalTimeMinutes !== undefined &&
    recipe.activeTimeMinutes !== undefined &&
    recipe.totalTimeMinutes < recipe.activeTimeMinutes
  ) {
    ctx.addIssue({
      code: 'custom',
      path: ['totalTimeMinutes'],
      message: 'totalTimeMinutes cannot be less than activeTimeMinutes',
    });
  }
}

function validateStepIngredientRefs(recipe: CrossFieldRecipe, ctx: z.RefinementCtx): void {
  if (!recipe.ingredients || !recipe.steps) return;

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
}

function validateRecipeCrossFields(recipe: CrossFieldRecipe, ctx: z.RefinementCtx): void {
  validateImportedPrivacy(recipe, ctx);
  validateTimeOrdering(recipe, ctx);
  validateStepIngredientRefs(recipe, ctx);
}

const RecipeCoreObjectSchema = z.object({
  title: z.string().trim().min(1).max(180),
  sourceType: RecipeOriginTypeSchema,
  sourceUrl: HttpUrlInputSchema.optional(),
  sourceAuthor: z.string().trim().min(1).max(120).optional(),
  sourceAuthorUrl: HttpUrlInputSchema.optional(),
  isPublic: z.boolean(),
  defaultSlots: z.array(MealSlotSchema),
  imageUrl: HttpUrlInputSchema.optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20),
  activeTimeMinutes: z.number().int().nonnegative(),
  totalTimeMinutes: z.number().int().nonnegative(),
  baseServings: z.number().positive(),
  equipment: z.array(EquipmentTypeSchema),
  note: z.string().trim().max(1000).optional(),
  unitConversions: UnitConversionsSchema,
  perPortionMacrosOverride: MacroProfileSchema.optional(),
  ingredients: z.array(RecipeIngredientSchema).min(1),
  steps: RecipeStepsSchema,
});

export const CreateRecipeSchema = RecipeCoreObjectSchema.extend({
  isPublic: RecipeCoreObjectSchema.shape.isPublic.default(false),
  defaultSlots: RecipeCoreObjectSchema.shape.defaultSlots.default([]),
  tags: RecipeCoreObjectSchema.shape.tags.default([]),
  equipment: RecipeCoreObjectSchema.shape.equipment.default([]),
  unitConversions: RecipeCoreObjectSchema.shape.unitConversions.default({}),
}).superRefine(validateRecipeCrossFields);
export type CreateRecipeInput = z.infer<typeof CreateRecipeSchema>;

export const UpdateRecipeSchema = RecipeCoreObjectSchema.partial()
  .extend({
    sourceUrl: RecipeCoreObjectSchema.shape.sourceUrl.nullable(),
    sourceAuthor: RecipeCoreObjectSchema.shape.sourceAuthor.nullable(),
    sourceAuthorUrl: RecipeCoreObjectSchema.shape.sourceAuthorUrl.nullable(),
    imageUrl: RecipeCoreObjectSchema.shape.imageUrl.nullable(),
    note: RecipeCoreObjectSchema.shape.note.nullable(),
    perPortionMacrosOverride: RecipeCoreObjectSchema.shape.perPortionMacrosOverride.nullable(),
  })
  .superRefine(validateRecipeCrossFields);
export type UpdateRecipeInput = z.infer<typeof UpdateRecipeSchema>;

export const RecipeResponseSchema = z.object({
  id: z.string().uuid(),
  ownerUserId: z.string().uuid(),
  householdId: z.string().uuid().nullable(),
  title: z.string().min(1).max(180),
  sourceType: RecipeOriginTypeSchema,
  sourceUrl: HttpUrlSchema.nullable(),
  sourceAuthor: z.string().nullable(),
  sourceAuthorUrl: HttpUrlSchema.nullable(),
  isPublic: z.boolean(),
  defaultSlots: z.array(MealSlotSchema),
  imageUrl: HttpUrlSchema.nullable(),
  tags: z.array(z.string()),
  activeTimeMinutes: z.number().int().nonnegative(),
  totalTimeMinutes: z.number().int().nonnegative(),
  baseServings: z.number().positive(),
  equipment: z.array(EquipmentTypeSchema),
  note: z.string().nullable(),
  unitConversions: UnitConversionsSchema,
  ingredients: z.array(RecipeIngredientSchema),
  steps: z.array(RecipeMicroStepSchema),
  perPortionMacrosOverride: MacroProfileSchema.nullable(),
  cachedPerPortionMacros: MacroProfileSchema.nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type RecipeResponse = z.infer<typeof RecipeResponseSchema>;

function optionalTrimmedString(
  maxLength: number
): z.ZodOptional<z.ZodPipe<z.ZodString, z.ZodTransform<string | undefined, string>>> {
  return z
    .string()
    .trim()
    .max(maxLength)
    .transform(value => (value.length > 0 ? value : undefined))
    .optional();
}

export const RecipeListQuerySchema = z.object({
  search: optionalTrimmedString(120),
  slot: MealSlotSchema.optional(),
  tag: optionalTrimmedString(40),
});
export type RecipeListQuery = z.infer<typeof RecipeListQuerySchema>;

export const RecipePdfQuerySchema = z.object({
  portions: z.coerce.number().finite().positive().max(1000).optional(),
  unit: EatUnitSchema.optional(),
  lang: LanguageSchema.optional(),
});
export type RecipePdfQuery = z.infer<typeof RecipePdfQuerySchema>;
