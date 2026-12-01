import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CloudModule } from '../cloud/cloud.module';
import { validateEnv } from '../config/env.schema';
import { PrismaModule } from '../prisma/prisma.module';
import { AppController } from './app.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
      validate: validateEnv,
    }),
    PrismaModule,
    CloudModule.forEdition(),
  ],
  controllers: [AppController],
})
export class AppModule {}
