import { createZodDto } from 'nestjs-zod';

import { ProductResponseSchema } from '@kajet/shared-contracts';

export class ProductResponseDto extends createZodDto(ProductResponseSchema) {}
