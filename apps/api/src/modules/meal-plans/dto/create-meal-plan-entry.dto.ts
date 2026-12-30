import { createZodDto } from 'nestjs-zod';

import { CreateMealPlanEntrySchema } from '@kajet/shared-contracts';

export class CreateMealPlanEntryDto extends createZodDto(CreateMealPlanEntrySchema) {}
