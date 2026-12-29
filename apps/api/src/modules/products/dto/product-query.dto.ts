import { createZodDto } from 'nestjs-zod';

import { ProductQuerySchema } from '@kajet/shared-contracts';

export class ProductQueryDto extends createZodDto(ProductQuerySchema) {}
