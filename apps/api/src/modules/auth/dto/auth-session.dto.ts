import { AuthSessionSchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class AuthSessionDto extends createZodDto(AuthSessionSchema) {}
