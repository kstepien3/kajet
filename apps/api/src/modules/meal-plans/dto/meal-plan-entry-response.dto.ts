import { MealPlanEntryResponseSchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class MealPlanEntryResponseDto extends createZodDto(MealPlanEntryResponseSchema) {}
