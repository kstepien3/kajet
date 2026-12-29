import { createZodDto } from 'nestjs-zod';

import { RecipePdfQuerySchema } from '@kajet/shared-contracts';

export class RecipePdfQueryDto extends createZodDto(RecipePdfQuerySchema) {}
