import { CreatePersonalProductSchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class CreatePersonalProductDto extends createZodDto(CreatePersonalProductSchema) {}
