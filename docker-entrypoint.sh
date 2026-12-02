#!/bin/sh
set -e

if [ -n "$DATABASE_URL" ]; then
  echo "Applying database migrations..."
  prisma migrate deploy --config /app/prisma7.config.ts
fi

exec "$@"
