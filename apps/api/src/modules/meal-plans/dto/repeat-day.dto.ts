import { createZodDto } from 'nestjs-zod';

import { RepeatDaySchema } from '@kajet/shared-contracts';

export class RepeatDayDto extends createZodDto(RepeatDaySchema) {}
