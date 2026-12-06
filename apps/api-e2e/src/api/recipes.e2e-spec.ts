import { randomUUID } from 'node:crypto';

import { AppModule } from '@api/app.module';
import { buildSwaggerDocument, HttpExceptionFilter, PrismaService } from '@core/index';
import { AuthSessionSchema, RecipeResponseSchema } from '@kajet/shared-contracts';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types';

describe('Recipes endpoints (E2E)', () => {
  async function setup() {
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

    async function registerUser(displayName: string) {
      const res = await http
        .post('/api/auth/register')
        .send({
          email: `recipes-e2e-${randomUUID()}@example.com`,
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
      registerUser,
      cleanup: async () => {
        if (createdUserIds.length > 0) {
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

  function makeOriginalRecipePayload() {
    return {
      title: 'Overnight Berry Oats',
      sourceType: 'original' as const,
      isPublic: false,
      defaultSlot: 'breakfast' as const,
      emoji: '🥣',
      bgTint: '#F4F0E8',
      tags: ['#family', '#quick'],
      activeTimeMinutes: 5,
      totalTimeMinutes: 10,
      baseServings: 2,
      equipment: ['bowl', 'knife_board'] as const,
      note: 'Best with fresh blueberries.',
      unitConversions: {
        yieldLabel: '2 bowls',
        gramsPerPortion: 250,
      },
      ingredients: [
        {
          id: 'ing-1',
          customName: 'Rolled oats',
          quantity: 100,
          unit: 'g' as const,
          aisle: 'dry_goods' as const,
          isStaple: false,
          macrosPer100: { kcal: 380, proteinG: 13, carbsG: 66, fatG: 7 },
        },
        {
          id: 'ing-2',
          customName: 'Milk',
          quantity: 200,
          unit: 'ml' as const,
          aisle: 'dairy' as const,
          isStaple: false,
          macrosPer100: { kcal: 50, proteinG: 3.3, carbsG: 4.8, fatG: 2 },
        },
      ],
      steps: [
        {
          id: 'step-1',
          order: 0,
          label: 'Mix base',
          instruction: 'Combine oats and milk in a bowl.',
          ingredientIds: ['ing-1', 'ing-2'],
        },
      ],
    };
  }

  it('should enforce 401 when unauthenticated on all /api/recipes endpoints', async () => {
    const { http, cleanup } = await setup();
    const someId = randomUUID();

    try {
      await http.get('/api/recipes').expect(401);
      await http.get(`/api/recipes/${someId}`).expect(401);
      await http.get(`/api/recipes/${someId}/pdf`).expect(401);
      await http.post('/api/recipes').send(makeOriginalRecipePayload()).expect(401);
      await http.patch(`/api/recipes/${someId}`).send({ title: 'Updated' }).expect(401);
      await http.delete(`/api/recipes/${someId}`).expect(401);
    } finally {
      await cleanup();
    }
  });

  it('should support full CRUD lifecycle, cached macros, search/slot/tag filters, and owner isolation', async () => {
    const { http, registerUser, cleanup } = await setup();

    try {
      const alice = await registerUser('Alice');
      const bob = await registerUser('Bob');

      const oatsRes = await http
        .post('/api/recipes')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .send(makeOriginalRecipePayload())
        .expect(201);

      const oats = RecipeResponseSchema.parse(oatsRes.body);
      expect(oats.ownerUserId).toBe(alice.user.id);
      expect(oats.cachedPerPortionMacros).toEqual({
        kcal: 240,
        proteinG: 9.8,
        carbsG: 37.8,
        fatG: 5.5,
      });

      const tomatoRes = await http
        .post('/api/recipes')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .send({
          title: 'Roasted Tomato Soup',
          sourceType: 'imported',
          sourceUrl: 'https://youtube.com/watch?v=tomato-soup',
          sourcePlatform: 'youtube',
          sourceName: 'YouTube Kitchen',
          sourceAuthor: 'Marek Kowalczyk',
          isPublic: false,
          defaultSlot: 'lunch_dinner',
          emoji: '🍅',
          bgTint: '#FBECE8',
          tags: ['#vegetarian', '#high-protein'],
          activeTimeMinutes: 10,
          totalTimeMinutes: 30,
          baseServings: 2,
          equipment: ['oven', 'baking_sheet', 'pot', 'blender'],
          unitConversions: { gramsPerPortion: 360 },
          perPortionMacrosOverride: { kcal: 245, proteinG: 9, carbsG: 30, fatG: 9 },
          ingredients: [
            {
              id: 'ing-1',
              customName: 'Plum tomatoes',
              quantity: 600,
              unit: 'g',
              aisle: 'produce',
              isStaple: false,
            },
            {
              id: 'ing-2',
              customName: 'Olive oil',
              quantity: 10,
              unit: 'ml',
              aisle: 'spices',
              isStaple: true,
            },
          ],
          steps: [
            {
              id: 'step-1',
              order: 0,
              label: 'Roast tomatoes',
              instruction: 'Roast tomatoes with olive oil for 18 minutes.',
              timerSeconds: 1080,
              isBackground: true,
              ingredientIds: ['ing-1', 'ing-2'],
            },
            {
              id: 'step-2',
              order: 1,
              label: 'Blend soup',
              instruction: 'Blend roasted tomatoes until smooth.',
              dependsOnStepId: 'step-1',
              ingredientIds: [],
            },
          ],
        })
        .expect(201);

      const soup = RecipeResponseSchema.parse(tomatoRes.body);
      expect(soup.cachedPerPortionMacros).toEqual({ kcal: 245, proteinG: 9, carbsG: 30, fatG: 9 });

      const aliceList = await http.get('/api/recipes').set('Authorization', `Bearer ${alice.accessToken}`).expect(200);
      expect(aliceList.body).toHaveLength(2);

      const bobList = await http.get('/api/recipes').set('Authorization', `Bearer ${bob.accessToken}`).expect(200);
      expect(bobList.body).toEqual([]);

      const byIngredient = await http
        .get('/api/recipes?search=plum')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .expect(200);
      expect(byIngredient.body.map((item: { id: string }) => item.id)).toEqual([soup.id]);

      const byTagSearch = await http
        .get('/api/recipes?search=high-protein')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .expect(200);
      expect(byTagSearch.body.map((item: { id: string }) => item.id)).toEqual([soup.id]);

      const bySlotAndTag = await http
        .get('/api/recipes?slot=breakfast&tag=%23QUICK')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .expect(200);
      expect(bySlotAndTag.body.map((item: { id: string }) => item.id)).toEqual([oats.id]);

      await http.get(`/api/recipes/${oats.id}`).set('Authorization', `Bearer ${bob.accessToken}`).expect(404);
      await http.get(`/api/recipes/${oats.id}/pdf`).set('Authorization', `Bearer ${bob.accessToken}`).expect(404);

      await http.get('/api/recipes/not-a-uuid').set('Authorization', `Bearer ${alice.accessToken}`).expect(400);
      await http.get('/api/recipes/not-a-uuid/pdf').set('Authorization', `Bearer ${alice.accessToken}`).expect(400);
      await http
        .get(`/api/recipes/${oats.id}/pdf?portions=0`)
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .expect(400);

      const defaultPdfRes = await http
        .get(`/api/recipes/${oats.id}/pdf`)
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .expect(200);
      expect(defaultPdfRes.headers['content-type']).toContain('application/pdf');
      expect(defaultPdfRes.headers['content-disposition']).toBe('attachment; filename="overnight-berry-oats.pdf"');
      expect(Buffer.isBuffer(defaultPdfRes.body)).toBe(true);
      expect((defaultPdfRes.body as Buffer).subarray(0, 5).toString('ascii')).toBe('%PDF-');

      const pdfRes = await http
        .get(`/api/recipes/${soup.id}/pdf?portions=3&unit=g&lang=pl`)
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .expect(200);
      expect(pdfRes.headers['content-type']).toContain('application/pdf');
      expect(pdfRes.headers['content-disposition']).toBe('attachment; filename="roasted-tomato-soup.pdf"');
      expect(Buffer.isBuffer(pdfRes.body)).toBe(true);
      expect((pdfRes.body as Buffer).subarray(0, 5).toString('ascii')).toBe('%PDF-');

      const fetched = await http
        .get(`/api/recipes/${oats.id}`)
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .expect(200);
      expect(fetched.body.title).toBe('Overnight Berry Oats');

      await http
        .patch(`/api/recipes/${oats.id}`)
        .set('Authorization', `Bearer ${bob.accessToken}`)
        .send({ title: 'Hijacked' })
        .expect(404);

      const patchedPublic = await http
        .patch(`/api/recipes/${oats.id}`)
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .send({ isPublic: true })
        .expect(200);
      expect(patchedPublic.body.isPublic).toBe(true);
      expect(patchedPublic.body.tags).toEqual(['#family', '#quick']);
      expect(patchedPublic.body.equipment).toEqual(['bowl', 'knife_board']);

      await http
        .patch(`/api/recipes/${oats.id}`)
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .send({ sourceType: 'imported' })
        .expect(400);

      const clearedSoup = await http
        .patch(`/api/recipes/${soup.id}`)
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .send({
          title: 'Roasted Tomato Soup v2',
          defaultSlot: null,
          perPortionMacrosOverride: null,
        })
        .expect(200);
      expect(clearedSoup.body.title).toBe('Roasted Tomato Soup v2');
      expect(clearedSoup.body.defaultSlot).toBeNull();
      expect(clearedSoup.body.cachedPerPortionMacros).toBeNull();

      await http.delete(`/api/recipes/${oats.id}`).set('Authorization', `Bearer ${bob.accessToken}`).expect(404);

      await http.delete(`/api/recipes/${oats.id}`).set('Authorization', `Bearer ${alice.accessToken}`).expect(204);

      await http.get(`/api/recipes/${oats.id}`).set('Authorization', `Bearer ${alice.accessToken}`).expect(404);
    } finally {
      await cleanup();
    }
  });

  it('should reject invalid recipe payloads and expose recipes endpoints in OpenAPI doc', async () => {
    const { app, http, registerUser, cleanup } = await setup();

    try {
      const alice = await registerUser('Alice');
      const base = makeOriginalRecipePayload();

      await http
        .post('/api/recipes')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .send({
          ...base,
          sourceType: 'imported',
          sourceUrl: 'https://example.com/private-recipe',
          isPublic: true,
        })
        .expect(400);

      await http
        .post('/api/recipes')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .send({
          ...base,
          activeTimeMinutes: 30,
          totalTimeMinutes: 15,
        })
        .expect(400);

      await http
        .post('/api/recipes')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .send({
          ...base,
          steps: [
            {
              id: 'step-1',
              order: 0,
              instruction: 'Use missing ingredient.',
              ingredientIds: ['missing-id'],
            },
          ],
        })
        .expect(400);

      const doc = buildSwaggerDocument(app);
      expect(doc.paths['/api/recipes']?.get).toBeDefined();
      expect(doc.paths['/api/recipes']?.post).toBeDefined();
      expect(doc.paths['/api/recipes/{id}']?.get).toBeDefined();
      expect(doc.paths['/api/recipes/{id}/pdf']?.get).toBeDefined();
      expect(doc.paths['/api/recipes/{id}']?.patch).toBeDefined();
      expect(doc.paths['/api/recipes/{id}']?.delete).toBeDefined();
    } finally {
      await cleanup();
    }
  });
});
