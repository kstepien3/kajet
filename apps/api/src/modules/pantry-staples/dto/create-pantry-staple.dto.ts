import { createZodDto } from 'nestjs-zod';

import { CreatePantryStapleSchema } from '@kajet/shared-contracts';

export class CreatePantryStapleDto extends createZodDto(CreatePantryStapleSchema) {}
