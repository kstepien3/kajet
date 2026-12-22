import { SlotSuggestionResponseSchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class SlotSuggestionResponseDto extends createZodDto(SlotSuggestionResponseSchema) {}
