# Stage 1: Build Angular SPA + NestJS API in Nx workspace
FROM node:24-bookworm-slim AS builder

WORKDIR /workspace

RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json ./apps/api/package.json
COPY libs/nutrition-engine/package.json ./libs/nutrition-engine/package.json
COPY libs/shared-contracts/package.json ./libs/shared-contracts/package.json

RUN pnpm install --frozen-lockfile

COPY . .

RUN pnpm exec prisma generate --config apps/api/prisma7.config.ts \
  && pnpm exec nx run-many -t build -p web,api \
  && pnpm exec nx run api:prune \
  && node -e "const fs=require('fs');const r=JSON.parse(fs.readFileSync('package.json','utf8'));const d=JSON.parse(fs.readFileSync('dist/apps/api/package.json','utf8'));if(r.packageManager)d.packageManager=r.packageManager;if(d.pnpm){delete d.pnpm.neverBuiltDependencies;delete d.pnpm.onlyBuiltDependencies;if(!Object.keys(d.pnpm).length)delete d.pnpm;}fs.writeFileSync('dist/apps/api/package.json',JSON.stringify(d,null,2)+'\n');"

# Stage 2: Single-container production runtime (NestJS API + @nestjs/serve-static SPA)
FROM node:24-bookworm-slim AS production

WORKDIR /app

RUN corepack enable \
  && apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && npm install -g prisma@7.10.1

ENV NODE_ENV=production \
    PORT=3000 \
    KAJET_EDITION=self-hosted \
    WEB_DIST_PATH=/app/public \
    NODE_PATH=/usr/local/lib/node_modules

COPY --from=builder /workspace/dist/apps/api/package.json ./package.json
COPY --from=builder /workspace/dist/apps/api/pnpm-lock.yaml ./pnpm-lock.yaml
COPY --from=builder /workspace/dist/apps/api/pnpm-workspace.yaml ./pnpm-workspace.yaml
COPY --from=builder /workspace/dist/apps/api/workspace_modules ./workspace_modules

RUN grep -q '^allowBuilds:' pnpm-workspace.yaml \
    || printf "\nallowBuilds:\n  '@prisma/engines': true\n  '@scarf/scarf': false\n  prisma: true\n" >> pnpm-workspace.yaml \
  && pnpm install --prod --frozen-lockfile

COPY --from=builder /workspace/dist/apps/api/main.js ./main.js
COPY --from=builder /workspace/dist/apps/api/assets ./assets
COPY --from=builder /workspace/dist/apps/web/browser ./public
COPY --from=builder /workspace/apps/api/prisma ./prisma
COPY --from=builder /workspace/apps/api/prisma7.config.ts ./prisma7.config.ts
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh

RUN chmod +x /usr/local/bin/docker-entrypoint.sh

ENTRYPOINT ["docker-entrypoint.sh"]

EXPOSE 3000

CMD ["node", "main.js"]
