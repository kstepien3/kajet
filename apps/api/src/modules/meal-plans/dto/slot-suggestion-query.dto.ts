import { createZodDto } from 'nestjs-zod';

import { SlotSuggestionQuerySchema } from '@kajet/shared-contracts';

export class SlotSuggestionQueryDto extends createZodDto(SlotSuggestionQuerySchema) {}
