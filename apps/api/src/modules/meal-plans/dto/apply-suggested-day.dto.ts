import { createZodDto } from 'nestjs-zod';

import { ApplySuggestedDaySchema } from '@kajet/shared-contracts';

export class ApplySuggestedDayDto extends createZodDto(ApplySuggestedDaySchema) {}
