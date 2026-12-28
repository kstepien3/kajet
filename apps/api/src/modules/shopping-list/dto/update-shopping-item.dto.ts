import { UpdateManualShoppingItemSchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class UpdateShoppingItemDto extends createZodDto(UpdateManualShoppingItemSchema) {}
