import { RecipePdfQuerySchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class RecipePdfQueryDto extends createZodDto(RecipePdfQuerySchema) {}
