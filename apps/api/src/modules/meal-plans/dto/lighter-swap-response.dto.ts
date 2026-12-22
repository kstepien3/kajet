import { LighterSwapResponseSchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class LighterSwapResponseDto extends createZodDto(LighterSwapResponseSchema) {}
