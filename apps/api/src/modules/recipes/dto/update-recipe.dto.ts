import { createZodDto } from 'nestjs-zod';

import { UpdateRecipeSchema } from '@kajet/shared-contracts';

export class UpdateRecipeDto extends createZodDto(UpdateRecipeSchema) {}
