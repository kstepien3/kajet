import { UpdatePantryStapleSchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class UpdatePantryStapleDto extends createZodDto(UpdatePantryStapleSchema) {}
