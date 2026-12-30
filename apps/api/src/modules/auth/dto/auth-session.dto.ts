import { createZodDto } from 'nestjs-zod';

import { AuthSessionSchema } from '@kajet/shared-contracts';

export class AuthSessionDto extends createZodDto(AuthSessionSchema) {}
