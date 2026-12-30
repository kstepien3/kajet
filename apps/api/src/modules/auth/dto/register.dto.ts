import { createZodDto } from 'nestjs-zod';

import { RegisterSchema } from '@kajet/shared-contracts';

export class RegisterDto extends createZodDto(RegisterSchema) {}
