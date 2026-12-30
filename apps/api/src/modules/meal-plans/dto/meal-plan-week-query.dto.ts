import { createZodDto } from 'nestjs-zod';

import { MealPlanWeekQuerySchema } from '@kajet/shared-contracts';

export class MealPlanWeekQueryDto extends createZodDto(MealPlanWeekQuerySchema) {}
