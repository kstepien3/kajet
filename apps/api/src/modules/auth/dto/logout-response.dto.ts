import { LogoutResponseSchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class LogoutResponseDto extends createZodDto(LogoutResponseSchema) {}
