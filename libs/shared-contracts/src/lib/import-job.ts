import { z } from 'zod';

import { CreateRecipeSchema } from './recipe';
import { LanguageSchema, UnitSystemSchema } from './units';

export const ImportSourceKindSchema = z.enum(['link', 'file']);
export type ImportSourceKind = z.infer<typeof ImportSourceKindSchema>;

export const ImportJobStatusSchema = z.enum(['queued', 'processing', 'completed', 'failed']);
export type ImportJobStatus = z.infer<typeof ImportJobStatusSchema>;

export const CreateImportJobSchema = z.object({
  sourceKind: ImportSourceKindSchema,
  sourceUrl: z.string().url().optional(),
  targetLanguage: LanguageSchema.default('en'),
  unitSystem: UnitSystemSchema.default('metric'),
});
export type CreateImportJobInput = z.infer<typeof CreateImportJobSchema>;

export const ImportedRecipeDraftSchema = CreateRecipeSchema.safeExtend({
  sourceType: z.literal('imported'),
  isPublic: z.literal(false),
});
export type ImportedRecipeDraft = z.infer<typeof ImportedRecipeDraftSchema>;
