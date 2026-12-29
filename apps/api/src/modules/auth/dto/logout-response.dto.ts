import { createZodDto } from 'nestjs-zod';

import { LogoutResponseSchema } from '@kajet/shared-contracts';

export class LogoutResponseDto extends createZodDto(LogoutResponseSchema) {}
