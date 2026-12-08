import { RecipeListQuerySchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class RecipeListQueryDto extends createZodDto(RecipeListQuerySchema) {}
