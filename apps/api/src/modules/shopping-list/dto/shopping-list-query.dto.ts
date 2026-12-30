import { createZodDto } from 'nestjs-zod';

import { ShoppingListQuerySchema } from '@kajet/shared-contracts';

export class ShoppingListQueryDto extends createZodDto(ShoppingListQuerySchema) {}
