import { createZodDto } from 'nestjs-zod';

import { UpdatePantryStapleSchema } from '@kajet/shared-contracts';

export class UpdatePantryStapleDto extends createZodDto(UpdatePantryStapleSchema) {}
