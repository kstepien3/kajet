import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';

import { AppModule } from '@api/app.module';
import { HttpExceptionFilter, PrismaService } from '@core/index';

describe('System endpoints (E2E)', () => {
  async function setup() {
    process.env['DATABASE_URL'] = process.env['DATABASE_URL'] ?? 'postgresql://kajet:pass@localhost:5432/kajet';
    process.env['REDIS_URL'] = process.env['REDIS_URL'] ?? 'redis://localhost:6379';

    const mockPrisma = {
      $connect: vi.fn().mockResolvedValue(undefined),
      $disconnect: vi.fn().mockResolvedValue(undefined),
      $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    };

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrisma)
      .compile();

    const app = moduleRef.createNestApplication<INestApplication<App>>();
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new HttpExceptionFilter());
    app.useLogger(false);
    await app.init();

    return {
      http: request(app.getHttpServer()),
      cleanup: () => app.close(),
    };
  }

  it('should return service metadata on GET /api', async () => {
    const { http, cleanup } = await setup();

    try {
      const res = await http.get('/api').expect(200);
      expect(res.body).toEqual({
        status: 'ok',
        service: 'kajet-api',
        edition: 'self-hosted',
      });
    } finally {
      await cleanup();
    }
  });

  it('should return healthy database status on GET /api/health', async () => {
    const { http, cleanup } = await setup();

    try {
      const res = await http.get('/api/health').expect(200);
      expect(res.body).toEqual({
        status: 'ok',
        service: 'kajet-api',
        edition: 'self-hosted',
        database: 'up',
      });
    } finally {
      await cleanup();
    }
  });
});
