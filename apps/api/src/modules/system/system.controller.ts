import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { EnvConfig, PrismaService } from '@core/index';

import { HealthStatusDto } from './dto/health-status.dto';
import { SystemInfoDto } from './dto/system-info.dto';

@ApiTags('system')
@Controller()
export class SystemController {
  readonly #configService: ConfigService<EnvConfig, true>;
  readonly #prisma: PrismaService;

  constructor(configService: ConfigService<EnvConfig, true>, prisma: PrismaService) {
    this.#configService = configService;
    this.#prisma = prisma;
  }

  @Get()
  @ApiOperation({
    summary: 'Get API service metadata',
    description: 'Returns service identity and active Open-Core edition (`self-hosted` or `cloud`).',
  })
  @ApiResponse({ status: 200, description: 'Service metadata', type: SystemInfoDto })
  getInfo(): SystemInfoDto {
    return {
      status: 'ok',
      service: 'kajet-api',
      edition: this.#configService.get('KAJET_EDITION', { infer: true }),
    };
  }

  @Get('health')
  @ApiOperation({
    summary: 'Check API and database health',
    description: 'Executes a lightweight database connectivity check for container health probes.',
  })
  @ApiResponse({ status: 200, description: 'API and PostgreSQL health state', type: HealthStatusDto })
  async getHealth(): Promise<HealthStatusDto> {
    let database: 'up' | 'down' = 'up';
    try {
      await this.#prisma.$queryRaw`SELECT 1`;
    } catch {
      database = 'down';
    }

    return {
      status: 'ok',
      service: 'kajet-api',
      edition: this.#configService.get('KAJET_EDITION', { infer: true }),
      database,
    };
  }
}
