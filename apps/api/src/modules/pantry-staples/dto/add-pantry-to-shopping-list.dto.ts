import { createZodDto } from 'nestjs-zod';

import { AddPantryToShoppingListSchema } from '@kajet/shared-contracts';

export class AddPantryToShoppingListDto extends createZodDto(AddPantryToShoppingListSchema) {}
