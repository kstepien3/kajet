import { PantryStapleSchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class PantryStapleResponseDto extends createZodDto(PantryStapleSchema) {}
