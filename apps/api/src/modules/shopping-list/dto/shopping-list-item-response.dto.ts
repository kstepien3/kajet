import { createZodDto } from 'nestjs-zod';

import { ShoppingListItemSchema } from '@kajet/shared-contracts';

export class ShoppingListItemResponseDto extends createZodDto(ShoppingListItemSchema) {}
