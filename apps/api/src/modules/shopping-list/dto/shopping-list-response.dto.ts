import { ShoppingListResponseSchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class ShoppingListResponseDto extends createZodDto(ShoppingListResponseSchema) {}
