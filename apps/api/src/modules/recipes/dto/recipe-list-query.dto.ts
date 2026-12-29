import { createZodDto } from 'nestjs-zod';

import { RecipeListQuerySchema } from '@kajet/shared-contracts';

export class RecipeListQueryDto extends createZodDto(RecipeListQuerySchema) {}
