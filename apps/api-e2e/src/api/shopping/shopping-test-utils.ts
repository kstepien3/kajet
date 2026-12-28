import { randomUUID } from 'node:crypto';

import { AppModule } from '@api/app.module';
import { HttpExceptionFilter, PrismaService } from '@core/index';
import {
  type AuthSession,
  AuthSessionSchema,
  type CreateRecipePayload,
  makeCreateRecipePayload,
  MealPlanEntryResponseSchema,
  type PantryStaple,
  PantryStapleSchema,
  RecipeResponseSchema,
  type ShoppingListResponse,
  ShoppingListResponseSchema,
} from '@kajet/shared-contracts';
import type { INestApplication } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import { ZodSerializerInterceptor, ZodValidationPipe } from 'nestjs-zod';
import request from 'supertest';
import type { App } from 'supertest/types';
import { z } from 'zod';

export interface ShoppingE2EContext {
  app: INestApplication<App>;
  http: ReturnType<typeof request>;
  prisma: PrismaService;
  registerUser: (displayName: string) => Promise<AuthSession>;
  cleanup: () => Promise<void>;
}

export async function setup(): Promise<ShoppingE2EContext> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleRef.createNestApplication<INestApplication<App>>();
  app.setGlobalPrefix('api');
  app.use(cookieParser());
  app.useGlobalPipes(new ZodValidationPipe());
  app.useGlobalInterceptors(new ZodSerializerInterceptor(new Reflector()));
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useLogger(false);
  await app.init();

  const prisma = app.get(PrismaService);
  const http = request(app.getHttpServer());
  const createdUserIds: string[] = [];
  const createdHouseholdIds: string[] = [];

  async function registerUser(displayName: string): Promise<AuthSession> {
    const res = await http
      .post('/api/auth/register')
      .send({
        email: `shopping-e2e-${randomUUID()}@example.com`,
        password: 'correct-horse-battery',
        displayName,
      })
      .expect(201);

    const session = AuthSessionSchema.parse(res.body);
    createdUserIds.push(session.user.id);
    if (session.user.activeHouseholdId) {
      createdHouseholdIds.push(session.user.activeHouseholdId);
    }
    return session;
  }

  return {
    app,
    http,
    prisma,
    registerUser,
    cleanup: async (): Promise<void> => {
      if (createdHouseholdIds.length > 0) {
        await prisma.shoppingListItem.deleteMany({ where: { householdId: { in: createdHouseholdIds } } });
        await prisma.pantryStaple.deleteMany({ where: { householdId: { in: createdHouseholdIds } } });
      }
      if (createdUserIds.length > 0) {
        await prisma.product.deleteMany({ where: { ownerUserId: { in: createdUserIds } } });
        await prisma.recipe.deleteMany({ where: { ownerUserId: { in: createdUserIds } } });
        await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
      }
      if (createdHouseholdIds.length > 0) {
        await prisma.household.deleteMany({ where: { id: { in: createdHouseholdIds } } });
      }
      await app.close();
    },
  };
}

export async function createRecipe(http: ReturnType<typeof request>, token: string, payload: object): Promise<string> {
  const res = await http.post('/api/recipes').set('Authorization', `Bearer ${token}`).send(payload).expect(201);
  return RecipeResponseSchema.parse(res.body).id;
}

export async function createEntry(
  http: ReturnType<typeof request>,
  token: string,
  payload: Record<string, unknown>
): Promise<string> {
  const res = await http.post('/api/meal-plans').set('Authorization', `Bearer ${token}`).send(payload).expect(201);
  return MealPlanEntryResponseSchema.parse(res.body).id;
}

export function getShoppingList(
  http: ReturnType<typeof request>,
  token: string,
  query: Record<string, string> | string
): request.Test {
  return http.get('/api/shopping-list').set('Authorization', `Bearer ${token}`).query(query);
}

export function parseShoppingList(body: unknown): ShoppingListResponse {
  return ShoppingListResponseSchema.parse(body);
}

/** Oats-style recipe: two scaled-by-1 ingredients when cooked with `cookPortions: 2`. */
export function makeOatsPayload(title = 'Overnight Berry Oats'): CreateRecipePayload {
  return makeCreateRecipePayload({
    title,
    baseServings: 2,
    ingredients: [
      {
        id: 'ing-oats',
        customName: 'Rolled oats',
        quantity: 100,
        unit: 'g',
        aisle: 'dry_goods',
        isStaple: false,
      },
      {
        id: 'ing-milk',
        customName: 'Milk',
        quantity: 200,
        unit: 'ml',
        aisle: 'dairy',
        isStaple: false,
      },
    ],
    steps: [
      {
        id: 'step-1',
        order: 0,
        label: 'Mix base',
        stepText: 'Combine oats and milk in a bowl.',
        ingredientIds: ['ing-oats', 'ing-milk'],
      },
    ],
  });
}

/** Bread-and-cheese toast recipe for merge and pruning scenarios. */
export function makeToastPayload(title = 'Cheese Toast'): CreateRecipePayload {
  return makeCreateRecipePayload({
    title,
    baseServings: 1,
    ingredients: [
      { id: 'ing-bread', customName: 'Bread', quantity: 2, unit: 'pcs', aisle: 'bakery', isStaple: false },
      { id: 'ing-cheese', customName: 'Cheese', quantity: 60, unit: 'g', aisle: 'dairy', isStaple: false },
    ],
    steps: [
      {
        id: 'step-1',
        order: 0,
        label: 'Toast',
        stepText: 'Toast the bread and top with cheese.',
        ingredientIds: ['ing-bread', 'ing-cheese'],
      },
    ],
  });
}

/** Strips the household link to simulate a legacy Meal Plan Entry row. */
export async function makeLegacyEntry(prisma: PrismaService, entryId: string): Promise<void> {
  await prisma.mealPlanEntry.update({ where: { id: entryId }, data: { householdId: null } });
}

/** Minimal personal Product row for staple linking tests. */
export async function createProduct(prisma: PrismaService, ownerId: string, name: string): Promise<string> {
  const product = await prisma.product.create({
    data: {
      source: 'personal',
      ownerUserId: ownerId,
      name,
      aisle: 'spices',
      kcalPer100: 0,
      proteinPer100: 0,
      carbsPer100: 0,
      fatPer100: 0,
      defaultUnit: 'pcs',
    },
    select: { id: true },
  });
  return product.id;
}

/** Convenience wrapper listing the Household's Pantry Staples for an anchor date, parsed against the shared contract. */
export async function listStaples(
  http: ReturnType<typeof request>,
  token: string,
  anchorDate: string
): Promise<PantryStaple[]> {
  const res = await http
    .get('/api/pantry-staples')
    .set('Authorization', `Bearer ${token}`)
    .query({ anchorDate })
    .expect(200);
  return z.array(PantryStapleSchema).parse(res.body);
}
