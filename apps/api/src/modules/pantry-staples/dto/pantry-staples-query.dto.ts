import { createZodDto } from 'nestjs-zod';

import { PantryStaplesQuerySchema } from '@kajet/shared-contracts';

export class PantryStaplesQueryDto extends createZodDto(PantryStaplesQuerySchema) {}
