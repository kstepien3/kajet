import { ShoppingListItemSchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class ShoppingListItemResponseDto extends createZodDto(ShoppingListItemSchema) {}
