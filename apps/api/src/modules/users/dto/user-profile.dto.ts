import { createZodDto } from 'nestjs-zod';

import { UserProfileSchema } from '@kajet/shared-contracts';

export class UserProfileDto extends createZodDto(UserProfileSchema) {}
