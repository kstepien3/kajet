import { createZodDto } from 'nestjs-zod';

import { LighterSwapResponseSchema } from '@kajet/shared-contracts';

export class LighterSwapResponseDto extends createZodDto(LighterSwapResponseSchema) {}
