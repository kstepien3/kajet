import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnvConfig } from '../config/env.schema';
import { PrismaService } from '../prisma/prisma.service';

export interface ApiHealthResponse {
  status: 'ok';
  service: 'kajet-api';
  edition: EnvConfig['KAJET_EDITION'];
  database: 'up' | 'down';
}

@Controller()
export class AppController {
  constructor(
    private readonly configService: ConfigService<EnvConfig, true>,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  getInfo(): Pick<ApiHealthResponse, 'status' | 'service' | 'edition'> {
    return {
      status: 'ok',
      service: 'kajet-api',
      edition: this.configService.get('KAJET_EDITION', { infer: true }),
    };
  }

  @Get('health')
  async getHealth(): Promise<ApiHealthResponse> {
    let database: 'up' | 'down' = 'up';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      database = 'down';
    }

    return {
      status: 'ok',
      service: 'kajet-api',
      edition: this.configService.get('KAJET_EDITION', { infer: true }),
      database,
    };
  }
}
