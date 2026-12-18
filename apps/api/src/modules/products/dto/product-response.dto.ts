import { ProductResponseSchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class ProductResponseDto extends createZodDto(ProductResponseSchema) {}
