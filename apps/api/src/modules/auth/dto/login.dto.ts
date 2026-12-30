import { createZodDto } from 'nestjs-zod';

import { LoginSchema } from '@kajet/shared-contracts';

export class LoginDto extends createZodDto(LoginSchema) {}
