import { UpdateMealPlanEntrySchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class UpdateMealPlanEntryDto extends createZodDto(UpdateMealPlanEntrySchema) {}
