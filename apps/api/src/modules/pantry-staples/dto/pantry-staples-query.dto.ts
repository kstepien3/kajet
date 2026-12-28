import { PantryStaplesQuerySchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class PantryStaplesQueryDto extends createZodDto(PantryStaplesQuerySchema) {}
