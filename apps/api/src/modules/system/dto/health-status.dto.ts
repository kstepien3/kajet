import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const HealthStatusSchema = z.object({
  status: z.literal('ok'),
  service: z.literal('kajet-api'),
  edition: z.enum(['self-hosted', 'cloud']),
  database: z.enum(['up', 'down']),
});

export class HealthStatusDto extends createZodDto(HealthStatusSchema) {}
