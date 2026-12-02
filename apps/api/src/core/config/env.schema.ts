import { z } from 'zod';

import { MIN_JWT_SECRET_LENGTH, parseJwtExpiresInSeconds } from './auth.config';

const optionalJwtSecretSchema = z.preprocess(
  val => (typeof val === 'string' && val.trim().length > 0 ? val.trim() : undefined),
  z.string().min(MIN_JWT_SECRET_LENGTH, `JWT_SECRET must be at least ${MIN_JWT_SECRET_LENGTH} characters`).optional()
);

const jwtExpiresInSecondsSchema = z
  .string()
  .trim()
  .min(1)
  .default('7d')
  .superRefine((raw, ctx) => {
    try {
      parseJwtExpiresInSeconds(raw);
    } catch (error) {
      ctx.addIssue({
        code: 'custom',
        message: error instanceof Error ? error.message : 'Invalid JWT_EXPIRES_IN',
      });
    }
  });

export const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    KAJET_EDITION: z.enum(['self-hosted', 'cloud']).default('self-hosted'),
    PORT: z.coerce.number().int().positive().default(3000),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    REDIS_URL: z.string().min(1, 'REDIS_URL is required'),
    JWT_SECRET: optionalJwtSecretSchema,
    JWT_SECRET_PATH: z.string().trim().min(1).default('./storage/jwt.secret'),
    JWT_EXPIRES_IN: jwtExpiresInSecondsSchema,
    FRONTEND_URL: z.string().optional(),
    SWAGGER_ENABLED: z.enum(['true', 'false']).optional(),
    WEB_DIST_PATH: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    if (env.KAJET_EDITION === 'cloud' && !env.JWT_SECRET) {
      ctx.addIssue({
        code: 'custom',
        path: ['JWT_SECRET'],
        message: 'JWT_SECRET is required when KAJET_EDITION=cloud',
      });
    }
  });

export type EnvConfig = z.infer<typeof EnvSchema>;

export function validateEnv(config: Record<string, unknown>): EnvConfig {
  const parsed = EnvSchema.safeParse(config);
  if (!parsed.success) {
    const details = parsed.error.issues.map(issue => `${issue.path.join('.') || 'env'}: ${issue.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  return parsed.data;
}
