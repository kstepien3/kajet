import { ProductQuerySchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class ProductQueryDto extends createZodDto(ProductQuerySchema) {}
