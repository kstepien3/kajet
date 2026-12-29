import { createZodDto } from 'nestjs-zod';

import { UpdateMealPlanEntrySchema } from '@kajet/shared-contracts';

export class UpdateMealPlanEntryDto extends createZodDto(UpdateMealPlanEntrySchema) {}
