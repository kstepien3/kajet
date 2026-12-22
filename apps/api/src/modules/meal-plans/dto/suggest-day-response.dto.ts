import { SuggestDayResponseSchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class SuggestDayResponseDto extends createZodDto(SuggestDayResponseSchema) {}
