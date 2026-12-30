import { createZodDto } from 'nestjs-zod';

import { UpdateManualShoppingItemSchema } from '@kajet/shared-contracts';

export class UpdateShoppingItemDto extends createZodDto(UpdateManualShoppingItemSchema) {}
