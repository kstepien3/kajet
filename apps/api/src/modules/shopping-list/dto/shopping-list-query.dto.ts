import { ShoppingListQuerySchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class ShoppingListQueryDto extends createZodDto(ShoppingListQuerySchema) {}
