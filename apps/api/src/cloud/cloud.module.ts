import { DynamicModule, Logger, Module } from '@nestjs/common';

/**
 * Isolated Cloud SaaS module boundary (billing, quotas, managed multi-tenancy).
 * Loaded exclusively when KAJET_EDITION=cloud; core modules must never import this folder.
 */
@Module({})
export class CloudModule {
  private static readonly logger = new Logger(CloudModule.name);

  static forEdition(edition = process.env['KAJET_EDITION']): DynamicModule {
    const enabled = edition === 'cloud';
    if (enabled) {
      this.logger.log('KAJET_EDITION=cloud: CloudModule enabled');
    }
    return {
      module: CloudModule,
      imports: [],
      providers: [],
      exports: [],
    };
  }
}
