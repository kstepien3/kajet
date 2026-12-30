import { createZodDto } from 'nestjs-zod';

import { CreatePersonalProductSchema } from '@kajet/shared-contracts';

export class CreatePersonalProductDto extends createZodDto(CreatePersonalProductSchema) {}
