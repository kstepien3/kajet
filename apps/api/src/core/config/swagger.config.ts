import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { cleanupOpenApiDoc } from 'nestjs-zod';

import { SESSION_COOKIE_NAME } from './auth.config';

/** Builds and cleans the Kajet OpenAPI document using Zod DTO definitions. */
export function buildSwaggerDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Kajet API')
    .setDescription('REST API for Kajet family cookbook, cooking assistant, meal planner, and shopping list.')
    .setVersion('1.0')
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT', in: 'header' }, 'user-jwt')
    .addCookieAuth(
      SESSION_COOKIE_NAME,
      { type: 'apiKey', in: 'cookie', name: SESSION_COOKIE_NAME },
      SESSION_COOKIE_NAME
    )
    .build();

  const document = cleanupOpenApiDoc(SwaggerModule.createDocument(app, config));
  document.tags = [
    { name: 'system', description: 'Service metadata and health checks' },
    { name: 'auth', description: 'Member registration, login, logout, and session lookup' },
    { name: 'users', description: 'Member and preference management' },
    { name: 'recipes', description: 'Personal Cookbook recipes CRUD and nutrition caching' },
  ];
  return document;
}
