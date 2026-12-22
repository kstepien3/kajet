import { SuggestDayRequestSchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class SuggestDayRequestDto extends createZodDto(SuggestDayRequestSchema) {}
