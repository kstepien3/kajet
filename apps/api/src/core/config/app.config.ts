export const DEFAULT_FRONTEND_URL = 'http://localhost:4200';

export function parseFrontendUrls(raw?: string): string[] {
  if (!raw) {
    return [DEFAULT_FRONTEND_URL];
  }

  const origins = raw
    .split(',')
    .map(item => item.trim().replace(/\/+$/, ''))
    .filter(item => item.length > 0);

  return origins.length > 0 ? origins : [DEFAULT_FRONTEND_URL];
}

export function isSwaggerEnabled(
  nodeEnv = process.env['NODE_ENV'],
  swaggerEnabled = process.env['SWAGGER_ENABLED']
): boolean {
  if (nodeEnv === 'production') {
    return swaggerEnabled === 'true';
  }
  return swaggerEnabled !== 'false';
}
