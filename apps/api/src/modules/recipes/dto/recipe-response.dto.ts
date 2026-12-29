import { createZodDto } from 'nestjs-zod';

import { RecipeResponseSchema } from '@kajet/shared-contracts';

export class RecipeResponseDto extends createZodDto(RecipeResponseSchema) {}
