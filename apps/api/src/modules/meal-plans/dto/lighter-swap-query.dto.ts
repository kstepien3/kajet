import { LighterSwapQuerySchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class LighterSwapQueryDto extends createZodDto(LighterSwapQuerySchema) {}
