import { CreateMealPlanEntrySchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class CreateMealPlanEntryDto extends createZodDto(CreateMealPlanEntrySchema) {}
