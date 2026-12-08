import { UpdateRecipeSchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class UpdateRecipeDto extends createZodDto(UpdateRecipeSchema) {}
