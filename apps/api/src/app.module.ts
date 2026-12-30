import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { DynamicModule, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { ServeStaticModule } from '@nestjs/serve-static';
import { ZodSerializerInterceptor, ZodValidationPipe } from 'nestjs-zod';

import { PrismaModule, validateEnv } from '@core/index';
import { AuthModule } from '@modules/auth';
import { MealPlansModule } from '@modules/meal-plans';
import { PantryStaplesModule } from '@modules/pantry-staples';
import { ProductsModule } from '@modules/products';
import { RecipesModule } from '@modules/recipes';
import { ShoppingListModule } from '@modules/shopping-list';
import { SystemModule } from '@modules/system';
import { UsersModule } from '@modules/users';

import { CloudModule } from './cloud/cloud.module';

function resolveWebStaticModule(): DynamicModule[] {
  const configured = process.env['WEB_DIST_PATH'];
  if (!configured && process.env['NODE_ENV'] !== 'production') return [];

  const candidates = configured
    ? [configured]
    : [resolve(process.cwd(), 'dist/apps/web/browser'), resolve(process.cwd(), 'public')];

  const rootPath = candidates.find(candidate => existsSync(resolve(candidate, 'index.html')));
  if (!rootPath) return [];

  return [
    ServeStaticModule.forRoot({
      rootPath,
      exclude: /^\/api(?:\/|$)/,
    }),
  ];
}

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
      validate: validateEnv,
    }),
    PrismaModule,
    AuthModule,
    UsersModule,
    RecipesModule,
    MealPlansModule,
    ProductsModule,
    PantryStaplesModule,
    ShoppingListModule,
    SystemModule,
    CloudModule.forEdition(),
    ...resolveWebStaticModule(),
  ],
  providers: [
    {
      provide: APP_PIPE,
      useClass: ZodValidationPipe,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: ZodSerializerInterceptor,
    },
  ],
})
export class AppModule {}
