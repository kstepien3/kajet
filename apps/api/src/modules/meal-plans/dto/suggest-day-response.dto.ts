import { createZodDto } from 'nestjs-zod';

import { SuggestDayResponseSchema } from '@kajet/shared-contracts';

export class SuggestDayResponseDto extends createZodDto(SuggestDayResponseSchema) {}
