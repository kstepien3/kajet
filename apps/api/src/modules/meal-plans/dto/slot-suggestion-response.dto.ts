import { createZodDto } from 'nestjs-zod';

import { SlotSuggestionResponseSchema } from '@kajet/shared-contracts';

export class SlotSuggestionResponseDto extends createZodDto(SlotSuggestionResponseSchema) {}
