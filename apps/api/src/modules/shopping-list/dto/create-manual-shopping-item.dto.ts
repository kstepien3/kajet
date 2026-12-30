import { createZodDto } from 'nestjs-zod';

import { CreateManualShoppingItemSchema } from '@kajet/shared-contracts';

export class CreateManualShoppingItemDto extends createZodDto(CreateManualShoppingItemSchema) {}
