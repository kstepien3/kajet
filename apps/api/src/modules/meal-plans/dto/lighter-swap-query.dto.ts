import { createZodDto } from 'nestjs-zod';

import { LighterSwapQuerySchema } from '@kajet/shared-contracts';

export class LighterSwapQueryDto extends createZodDto(LighterSwapQuerySchema) {}
