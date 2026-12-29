import { createZodDto } from 'nestjs-zod';

import { MealPlanEntryResponseSchema } from '@kajet/shared-contracts';

export class MealPlanEntryResponseDto extends createZodDto(MealPlanEntryResponseSchema) {}
