import { createZodDto } from 'nestjs-zod';

import { CreateRecipeSchema } from '@kajet/shared-contracts';

export class CreateRecipeDto extends createZodDto(CreateRecipeSchema) {}
