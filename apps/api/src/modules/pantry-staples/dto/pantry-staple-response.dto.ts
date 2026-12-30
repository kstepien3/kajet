import { createZodDto } from 'nestjs-zod';

import { PantryStapleSchema } from '@kajet/shared-contracts';

export class PantryStapleResponseDto extends createZodDto(PantryStapleSchema) {}
