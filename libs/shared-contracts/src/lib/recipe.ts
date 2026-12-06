import { z } from 'zod';

import { MealSlotSchema } from './meal-plan';
import { MacroProfileSchema, UnitConversionsSchema } from './nutrition';
import { EatUnitSchema, IngredientUnitSchema, LanguageSchema, SupermarketAisleSchema } from './units';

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

export const RecipeSourcePlatformSchema = z.enum(['blog', 'youtube', 'pdf', 'instagram', 'other']);
export type RecipeSourcePlatform = z.infer<typeof RecipeSourcePlatformSchema>;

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

export const RecipeMicroStepSchema = z.object({
  id: z.string().trim().min(1),
  order: z.number().int().nonnegative(),
  label: z.string().trim().min(1).max(80).optional(),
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

function validateRecipeCrossFields(
  recipe: {
    sourceType?: RecipeOriginType;
    isPublic?: boolean;
    activeTimeMinutes?: number;
    totalTimeMinutes?: number;
    ingredients?: readonly { id: string }[];
    steps?: readonly { id: string; ingredientIds: readonly string[] }[];
  },
  ctx: z.RefinementCtx
): void {
  if (recipe.sourceType === 'imported' && recipe.isPublic === true) {
    ctx.addIssue({
      code: 'custom',
      path: ['isPublic'],
      message: 'Imported recipes are strictly private and cannot be published',
    });
  }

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

  if (recipe.ingredients && recipe.steps) {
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
}

const RecipeCoreObjectSchema = z.object({
  title: z.string().trim().min(1).max(180),
  sourceType: RecipeOriginTypeSchema,
  sourceUrl: z.string().trim().url().max(2000).optional(),
  sourcePlatform: RecipeSourcePlatformSchema.optional(),
  sourceName: z.string().trim().min(1).max(120).optional(),
  sourceAuthor: z.string().trim().min(1).max(120).optional(),
  isPublic: z.boolean(),
  defaultSlot: MealSlotSchema.optional(),
  imageUrl: z.string().trim().url().max(2000).optional(),
  emoji: z.string().trim().min(1).max(16).optional(),
  bgTint: z.string().trim().min(1).max(40).optional(),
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
  tags: RecipeCoreObjectSchema.shape.tags.default([]),
  equipment: RecipeCoreObjectSchema.shape.equipment.default([]),
  unitConversions: RecipeCoreObjectSchema.shape.unitConversions.default({}),
}).superRefine(validateRecipeCrossFields);
export type CreateRecipeInput = z.infer<typeof CreateRecipeSchema>;

export const UpdateRecipeSchema = RecipeCoreObjectSchema.partial()
  .extend({
    sourceUrl: RecipeCoreObjectSchema.shape.sourceUrl.nullable(),
    sourcePlatform: RecipeCoreObjectSchema.shape.sourcePlatform.nullable(),
    sourceName: RecipeCoreObjectSchema.shape.sourceName.nullable(),
    sourceAuthor: RecipeCoreObjectSchema.shape.sourceAuthor.nullable(),
    defaultSlot: RecipeCoreObjectSchema.shape.defaultSlot.nullable(),
    imageUrl: RecipeCoreObjectSchema.shape.imageUrl.nullable(),
    emoji: RecipeCoreObjectSchema.shape.emoji.nullable(),
    bgTint: RecipeCoreObjectSchema.shape.bgTint.nullable(),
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
  sourceUrl: z.string().url().nullable(),
  sourcePlatform: RecipeSourcePlatformSchema.nullable(),
  sourceName: z.string().nullable(),
  sourceAuthor: z.string().nullable(),
  isPublic: z.boolean(),
  defaultSlot: MealSlotSchema.nullable(),
  imageUrl: z.string().url().nullable(),
  emoji: z.string().nullable(),
  bgTint: z.string().nullable(),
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
