import { RecipeResponseSchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class RecipeResponseDto extends createZodDto(RecipeResponseSchema) {}
