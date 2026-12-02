import { UserProfileSchema } from '@kajet/shared-contracts';
import { createZodDto } from 'nestjs-zod';

export class UserProfileDto extends createZodDto(UserProfileSchema) {}
