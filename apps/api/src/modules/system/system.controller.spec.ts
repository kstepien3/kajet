import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';

import { type EnvConfig, PrismaService } from '@core/index';

import { SystemController } from './system.controller';

describe('SystemController', () => {
  async function setup(edition: EnvConfig['KAJET_EDITION'] = 'self-hosted', dbHealthy = true) {
    const queryRaw = dbHealthy
      ? vi.fn().mockResolvedValue([{ '?column?': 1 }])
      : vi.fn().mockRejectedValue(new Error('connection refused'));

    const moduleRef = await Test.createTestingModule({
      controllers: [SystemController],
      providers: [
        {
          provide: ConfigService,
          useValue: { get: () => edition },
        },
        {
          provide: PrismaService,
          useValue: { $queryRaw: queryRaw },
        },
      ],
    }).compile();

    return {
      controller: moduleRef.get(SystemController),
      queryRaw,
    };
  }

  it('should return service metadata when queried', async () => {
    const { controller } = await setup('self-hosted');

    expect(controller.getInfo()).toEqual({
      status: 'ok',
      service: 'kajet-api',
      edition: 'self-hosted',
    });
  });

  it('should report database up when health query succeeds', async () => {
    const { controller, queryRaw } = await setup('self-hosted', true);

    await expect(controller.getHealth()).resolves.toEqual({
      status: 'ok',
      service: 'kajet-api',
      edition: 'self-hosted',
      database: 'up',
    });
    expect(queryRaw).toHaveBeenCalledTimes(1);
  });

  it('should report database down when health query rejects', async () => {
    const { controller } = await setup('cloud', false);

    await expect(controller.getHealth()).resolves.toEqual({
      status: 'ok',
      service: 'kajet-api',
      edition: 'cloud',
      database: 'down',
    });
  });
});
