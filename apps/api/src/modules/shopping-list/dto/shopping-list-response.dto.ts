import { createZodDto } from 'nestjs-zod';

import { ShoppingListResponseSchema } from '@kajet/shared-contracts';

export class ShoppingListResponseDto extends createZodDto(ShoppingListResponseSchema) {}
