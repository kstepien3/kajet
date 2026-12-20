import { ApplySuggestedDaySchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class ApplySuggestedDayDto extends createZodDto(ApplySuggestedDaySchema) {}
