import { createZodDto } from 'nestjs-zod';

import { UpdateUserPreferencesSchema } from '@kajet/shared-contracts';

export class UpdateUserPreferencesDto extends createZodDto(UpdateUserPreferencesSchema) {}
