import { createZodDto } from 'nestjs-zod';

import { SuggestDayRequestSchema } from '@kajet/shared-contracts';

export class SuggestDayRequestDto extends createZodDto(SuggestDayRequestSchema) {}
