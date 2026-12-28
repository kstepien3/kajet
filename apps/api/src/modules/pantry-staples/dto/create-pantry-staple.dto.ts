import { CreatePantryStapleSchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class CreatePantryStapleDto extends createZodDto(CreatePantryStapleSchema) {}
