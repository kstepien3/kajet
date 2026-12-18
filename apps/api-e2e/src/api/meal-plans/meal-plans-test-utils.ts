import { randomUUID } from 'node:crypto';

import { AppModule } from '@api/app.module';
import { HttpExceptionFilter, PrismaService } from '@core/index';
import {
  type AuthSession,
  AuthSessionSchema,
  type CreateRecipePayload,
  makeCreateRecipePayload,
  type MealPlanEntryResponse,
  MealPlanEntryResponseSchema,
  RecipeResponseSchema,
} from '@kajet/shared-contracts';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types';

export interface MealPlansE2EContext {
  app: INestApplication<App>;
  http: ReturnType<typeof request>;
  prisma: PrismaService;
  registerUser: (displayName: string) => Promise<AuthSession>;
  cleanup: () => Promise<void>;
}

export async function setup(): Promise<MealPlansE2EContext> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleRef.createNestApplication<INestApplication<App>>();
  app.setGlobalPrefix('api');
  app.use(cookieParser());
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
        email: `meal-plans-e2e-${randomUUID()}@example.com`,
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

export function makeOatsRecipePayload(): CreateRecipePayload {
  return makeCreateRecipePayload({
    title: 'Overnight Berry Oats',
    sourceType: 'original',
    isPublic: false,
    defaultSlots: ['breakfast'],
    tags: [],
    activeTimeMinutes: 5,
    totalTimeMinutes: 10,
    baseServings: 2,
    equipment: ['bowl'],
    unitConversions: {
      yieldLabel: '2 bowls',
      gramsPerPortion: 250,
    },
    ingredients: [
      {
        id: 'ing-1',
        customName: 'Rolled oats',
        quantity: 100,
        unit: 'g',
        aisle: 'dry_goods',
        isStaple: false,
        macrosPer100: { kcal: 380, proteinG: 13, carbsG: 66, fatG: 7 },
      },
      {
        id: 'ing-2',
        customName: 'Milk',
        quantity: 200,
        unit: 'ml',
        aisle: 'dairy',
        isStaple: false,
        macrosPer100: { kcal: 50, proteinG: 3.3, carbsG: 4.8, fatG: 2 },
      },
    ],
    steps: [
      {
        id: 'step-1',
        order: 0,
        label: 'Mix base',
        stepText: 'Combine oats and milk in a bowl.',
        ingredientIds: ['ing-1', 'ing-2'],
      },
    ],
  });
}

export async function createRecipe(http: ReturnType<typeof request>, token: string, payload: object): Promise<string> {
  const res = await http.post('/api/recipes').set('Authorization', `Bearer ${token}`).send(payload).expect(201);
  return RecipeResponseSchema.parse(res.body).id;
}

export async function createEntry(
  http: ReturnType<typeof request>,
  token: string,
  payload: Record<string, unknown>
): Promise<MealPlanEntryResponse> {
  const res = await http.post('/api/meal-plans').set('Authorization', `Bearer ${token}`).send(payload).expect(201);
  return MealPlanEntryResponseSchema.parse(res.body);
}
