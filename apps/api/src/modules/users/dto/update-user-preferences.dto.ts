import { UpdateUserPreferencesSchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class UpdateUserPreferencesDto extends createZodDto(UpdateUserPreferencesSchema) {}
