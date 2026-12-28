import { AddPantryToShoppingListSchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class AddPantryToShoppingListDto extends createZodDto(AddPantryToShoppingListSchema) {}
