import { randomUUID } from 'node:crypto';

import { buildSwaggerDocument } from '@core/index';
import { makeCreateRecipePayload, MealPlanEntryResponseSchema } from '@kajet/shared-contracts';

import { createEntry, createRecipe, makeOatsRecipePayload, setup } from './meal-plans-test-utils';

describe('MealPlans weekly fetch and entry CRUD (E2E)', () => {
  it('should enforce 401 when unauthenticated on all /api/meal-plans endpoints', async () => {
    const { http, cleanup } = await setup();

    try {
      const someId = randomUUID();
      await http.get('/api/meal-plans?weekStart=2027-01-04').expect(401);
      await http.post('/api/meal-plans').send({ planDate: '2027-01-04', slot: 'breakfast' }).expect(401);
      await http.patch(`/api/meal-plans/${someId}`).send({ eatingOut: true }).expect(401);
      await http.delete(`/api/meal-plans/${someId}`).expect(401);
      await http
        .post('/api/meal-plans/repeat-day')
        .send({ sourceDate: '2027-01-04', targetDate: '2027-01-11', mode: 'append' })
        .expect(401);
    } finally {
      await cleanup();
    }
  });

  it('should fetch the requested ISO week with Monday-Sunday boundaries and slot chronology', async () => {
    const { http, registerUser, cleanup } = await setup();

    try {
      const alice = await registerUser('Alice');
      const token = alice.accessToken;

      await createEntry(http, token, { planDate: '2027-01-10', slot: 'supper', customLabel: 'Sunday leftovers' });
      await createEntry(http, token, { planDate: '2027-01-11', slot: 'breakfast', customLabel: 'Next week Monday' });
      await createEntry(http, token, {
        planDate: '2027-01-03',
        slot: 'breakfast',
        customLabel: 'Previous week Sunday',
      });
      await createEntry(http, token, { planDate: '2027-01-04', slot: 'snack_other', customLabel: 'Monday snack' });
      await createEntry(http, token, { planDate: '2027-01-04', slot: 'breakfast', customLabel: 'Monday breakfast' });

      const weekRes = await http
        .get('/api/meal-plans?weekStart=2027-01-04')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      const weekBody: unknown[] = weekRes.body;
      const week = weekBody.map(item => MealPlanEntryResponseSchema.parse(item));
      expect(week.map(entry => [entry.planDate, entry.slot, entry.customLabel])).toEqual([
        ['2027-01-04', 'breakfast', 'Monday breakfast'],
        ['2027-01-04', 'snack_other', 'Monday snack'],
        ['2027-01-10', 'supper', 'Sunday leftovers'],
      ]);

      const midWeekRes = await http
        .get('/api/meal-plans?weekStart=2027-01-06')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(midWeekRes.body).toEqual(weekRes.body);

      await http.get('/api/meal-plans').set('Authorization', `Bearer ${token}`).expect(400);
      await http.get('/api/meal-plans?weekStart=04-01-2027').set('Authorization', `Bearer ${token}`).expect(400);
    } finally {
      await cleanup();
    }
  });

  it('should support recipe entry CRUD with contract defaults, scaled computedMacros, and 4A shape rejections', async () => {
    const { http, registerUser, cleanup } = await setup();

    try {
      const alice = await registerUser('Alice');
      const bob = await registerUser('Bob');
      const token = alice.accessToken;

      const oatsId = await createRecipe(http, token, makeOatsRecipePayload());

      const created = await createEntry(http, token, { planDate: '2027-01-04', slot: 'breakfast', recipeId: oatsId });
      expect(created).toMatchObject({
        userId: alice.user.id,
        recipeId: oatsId,
        entryKind: 'recipe',
        cookPortions: 1,
        eatPortions: 1,
        eatUnit: 'portion',
        eatingOut: false,
        customLabel: null,
        quickMacros: null,
        components: null,
        computedMacros: { kcal: 240, proteinG: 9.8, carbsG: 37.8, fatG: 5.5 },
      });
      expect(created.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

      await http
        .post('/api/meal-plans')
        .set('Authorization', `Bearer ${token}`)
        .send({
          planDate: '2027-01-04',
          slot: 'breakfast',
          recipeId: oatsId,
          components: [{ id: 'comp-1', label: 'Oats', eatGrams: 100, recipeId: oatsId }],
        })
        .expect(400);

      await http
        .post('/api/meal-plans')
        .set('Authorization', `Bearer ${token}`)
        .send({
          planDate: '2027-01-04',
          slot: 'breakfast',
          components: [{ id: 'comp-1', label: 'Oats', eatGrams: 100, recipeId: oatsId }],
        })
        .expect(400);

      await http
        .post('/api/meal-plans')
        .set('Authorization', `Bearer ${token}`)
        .send({
          planDate: '2027-01-04',
          slot: 'breakfast',
          quickMacros: { kcal: 250, proteinG: 10, carbsG: 30, fatG: 8 },
        })
        .expect(400);

      await http
        .post('/api/meal-plans')
        .set('Authorization', `Bearer ${token}`)
        .send({ planDate: '2027-01-04', slot: 'breakfast' })
        .expect(400);

      const foreignRecipeRes = await http
        .post('/api/meal-plans')
        .set('Authorization', `Bearer ${bob.accessToken}`)
        .send({ planDate: '2027-01-04', slot: 'breakfast', recipeId: oatsId })
        .expect(404);
      expect(foreignRecipeRes.body.message).toContain('Recipe');

      const doubled = await http
        .patch(`/api/meal-plans/${created.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ eatPortions: 2 })
        .expect(200);
      expect(MealPlanEntryResponseSchema.parse(doubled.body).computedMacros).toEqual({
        kcal: 480,
        proteinG: 19.6,
        carbsG: 75.6,
        fatG: 11,
      });

      const grams = await http
        .patch(`/api/meal-plans/${created.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ eatUnit: 'g', eatPortions: 500 })
        .expect(200);
      expect(MealPlanEntryResponseSchema.parse(grams.body).computedMacros).toEqual({
        kcal: 480,
        proteinG: 19.6,
        carbsG: 75.6,
        fatG: 11,
      });

      const moved = await http
        .patch(`/api/meal-plans/${created.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ slot: 'lunch_dinner', planDate: '2027-01-05', cookPortions: 1.5 })
        .expect(200);
      expect(MealPlanEntryResponseSchema.parse(moved.body)).toMatchObject({
        slot: 'lunch_dinner',
        planDate: '2027-01-05',
        cookPortions: 1.5,
      });

      await http
        .patch(`/api/meal-plans/${created.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ recipeId: randomUUID() })
        .expect(404);

      await http
        .patch(`/api/meal-plans/${created.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ recipeId: null })
        .expect(400);

      const unlabeled = await http
        .patch(`/api/meal-plans/${created.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ recipeId: null, customLabel: "Grandma's oats (deleted)" })
        .expect(200);
      expect(MealPlanEntryResponseSchema.parse(unlabeled.body)).toMatchObject({
        recipeId: null,
        entryKind: 'recipe',
        customLabel: "Grandma's oats (deleted)",
        computedMacros: null,
      });

      await http.delete(`/api/meal-plans/${created.id}`).set('Authorization', `Bearer ${token}`).expect(204);

      const afterDelete = await http
        .get('/api/meal-plans?weekStart=2027-01-04')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(afterDelete.body).toEqual([]);

      await http.delete(`/api/meal-plans/${created.id}`).set('Authorization', `Bearer ${token}`).expect(404);
    } finally {
      await cleanup();
    }
  });

  it('should return null computedMacros when macros or conversion metadata are missing', async () => {
    const { http, registerUser, cleanup } = await setup();

    try {
      const alice = await registerUser('Alice');
      const token = alice.accessToken;

      const plainId = await createRecipe(http, token, makeCreateRecipePayload({ title: 'Mystery Stew' }));
      const plainEntry = await createEntry(http, token, { planDate: '2027-01-04', slot: 'supper', recipeId: plainId });
      expect(plainEntry.computedMacros).toBeNull();

      const soupId = await createRecipe(
        http,
        token,
        makeCreateRecipePayload({
          title: 'Roasted Tomato Soup',
          unitConversions: { gramsPerPortion: 360 },
          perPortionMacrosOverride: { kcal: 245, proteinG: 9, carbsG: 30, fatG: 9 },
        })
      );
      const soupEntry = await createEntry(http, token, {
        planDate: '2027-01-04',
        slot: 'lunch_dinner',
        recipeId: soupId,
      });
      expect(soupEntry.computedMacros).toEqual({ kcal: 245, proteinG: 9, carbsG: 30, fatG: 9 });

      const switched = await http
        .patch(`/api/meal-plans/${soupEntry.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ eatUnit: 'ml', eatPortions: 360 })
        .expect(200);
      expect(MealPlanEntryResponseSchema.parse(switched.body).computedMacros).toBeNull();
    } finally {
      await cleanup();
    }
  });

  it('should expose meal-plans endpoints in the OpenAPI doc', async () => {
    const { app, cleanup } = await setup();

    try {
      const doc = buildSwaggerDocument(app);
      expect(doc.paths['/api/meal-plans']?.get).toBeDefined();
      expect(doc.paths['/api/meal-plans']?.post).toBeDefined();
      expect(doc.paths['/api/meal-plans/{id}']?.patch).toBeDefined();
      expect(doc.paths['/api/meal-plans/{id}']?.delete).toBeDefined();
      expect(doc.paths['/api/meal-plans/repeat-day']?.post).toBeDefined();
    } finally {
      await cleanup();
    }
  });
});
