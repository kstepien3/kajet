import { CreateRecipeSchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class CreateRecipeDto extends createZodDto(CreateRecipeSchema) {}
