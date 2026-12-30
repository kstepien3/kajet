import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { type OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';

import { buildSwaggerDocument, HttpExceptionFilter, isSwaggerEnabled, parseFrontendUrls } from '@core/index';

import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.set('trust proxy', 1);

  app.enableCors({
    origin: parseFrontendUrls(process.env['FRONTEND_URL']),
    methods: 'GET, PUT, POST, DELETE, PATCH, OPTIONS',
    allowedHeaders: 'Content-Type, Authorization',
    credentials: true,
  });

  const httpLogger = new Logger('HTTP');
  app.use((req: Request, res: Response, next: NextFunction) => {
    const { method, originalUrl } = req;
    const start = Date.now();
    res.on('finish', () => {
      const duration = Date.now() - start;
      httpLogger.log(`${method} ${originalUrl} ${res.statusCode} - ${duration}ms`);
    });
    next();
  });

  app.setGlobalPrefix('api');
  app.enableShutdownHooks();
  app.use(cookieParser());
  app.useGlobalFilters(new HttpExceptionFilter());

  if (isSwaggerEnabled()) {
    const documentFactory = (): OpenAPIObject => buildSwaggerDocument(app);

    SwaggerModule.setup('api/docs', app, documentFactory, {
      swaggerOptions: { persistAuthorization: true },
    });
  }

  const port = Number(process.env['PORT'] ?? 3000);
  await app.listen(port, '0.0.0.0');

  if (process.env['NX_READY_SIGNAL_SOCKET']) {
    try {
      const readySignal: { emitReadySignal(server: unknown): boolean } = await import(
        /* webpackIgnore: true */ '@nx/js/ready-signal'
      );
      readySignal.emitReadySignal(app.getHttpServer());
    } catch {
      // @nx/js isn't installed in production containers
    }
  }

  Logger.log(`Application is running on: http://localhost:${port}/api`);
}

void bootstrap();
