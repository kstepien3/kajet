import { CreateManualShoppingItemSchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class CreateManualShoppingItemDto extends createZodDto(CreateManualShoppingItemSchema) {}
