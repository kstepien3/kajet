import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const SystemInfoSchema = z.object({
  status: z.literal('ok'),
  service: z.literal('kajet-api'),
  edition: z.enum(['self-hosted', 'cloud']),
});

export class SystemInfoDto extends createZodDto(SystemInfoSchema) {}
