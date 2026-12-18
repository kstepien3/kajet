import { RepeatDaySchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class RepeatDayDto extends createZodDto(RepeatDaySchema) {}
