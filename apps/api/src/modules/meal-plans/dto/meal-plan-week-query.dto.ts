import { MealPlanWeekQuerySchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class MealPlanWeekQueryDto extends createZodDto(MealPlanWeekQuerySchema) {}
