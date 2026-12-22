import { SlotSuggestionQuerySchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class SlotSuggestionQueryDto extends createZodDto(SlotSuggestionQuerySchema) {}
