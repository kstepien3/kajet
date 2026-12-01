import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service';
import { AppController } from './app.controller';

describe('AppController', () => {
  it('returns service metadata and checks database health', async () => {
    const queryRaw = vi.fn().mockResolvedValue([{ '?column?': 1 }]);
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        {
          provide: ConfigService,
          useValue: { get: () => 'self-hosted' },
        },
        {
          provide: PrismaService,
          useValue: { $queryRaw: queryRaw },
        },
      ],
    }).compile();

    const controller = module.get(AppController);
    expect(controller.getInfo()).toEqual({
      status: 'ok',
      service: 'kajet-api',
      edition: 'self-hosted',
    });

    await expect(controller.getHealth()).resolves.toEqual({
      status: 'ok',
      service: 'kajet-api',
      edition: 'self-hosted',
      database: 'up',
    });
    expect(queryRaw).toHaveBeenCalledTimes(1);
  });

  it('reports database down when health query rejects', async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        {
          provide: ConfigService,
          useValue: { get: () => 'cloud' },
        },
        {
          provide: PrismaService,
          useValue: {
            $queryRaw: vi.fn().mockRejectedValue(new Error('connection refused')),
          },
        },
      ],
    }).compile();

    const controller = module.get(AppController);
    await expect(controller.getHealth()).resolves.toEqual({
      status: 'ok',
      service: 'kajet-api',
      edition: 'cloud',
      database: 'down',
    });
  });
});
