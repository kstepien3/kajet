import { MealPlanEntryResponseSchema } from '@kajet/shared-contracts';

import { createEntry, createRecipe, makeOatsRecipePayload, setup } from './meal-plans-test-utils';

describe('MealPlans ownership, eatingOut, repeat-day, and recipe-delete history (E2E)', () => {
  it('should enforce ownership isolation on list, patch, delete, create, and repeat-day', async () => {
    const { http, registerUser, cleanup } = await setup();

    try {
      const alice = await registerUser('Alice');
      const bob = await registerUser('Bob');
      const token = alice.accessToken;

      const oatsId = await createRecipe(http, token, makeOatsRecipePayload());
      const aliceEntry = await createEntry(http, token, {
        planDate: '2027-01-04',
        slot: 'breakfast',
        recipeId: oatsId,
      });

      const bobWeek = await http
        .get('/api/meal-plans?weekStart=2027-01-04')
        .set('Authorization', `Bearer ${bob.accessToken}`)
        .expect(200);
      expect(bobWeek.body).toEqual([]);

      await http
        .patch(`/api/meal-plans/${aliceEntry.id}`)
        .set('Authorization', `Bearer ${bob.accessToken}`)
        .send({ eatingOut: true })
        .expect(404);

      await http
        .delete(`/api/meal-plans/${aliceEntry.id}`)
        .set('Authorization', `Bearer ${bob.accessToken}`)
        .expect(404);

      const bobRepeat = await http
        .post('/api/meal-plans/repeat-day')
        .set('Authorization', `Bearer ${bob.accessToken}`)
        .send({ sourceDate: '2027-01-04', targetDate: '2027-01-05', mode: 'append' })
        .expect(200);
      expect(bobRepeat.body).toEqual([]);

      await http
        .post('/api/meal-plans')
        .set('Authorization', `Bearer ${bob.accessToken}`)
        .send({ planDate: '2027-01-05', slot: 'breakfast', recipeId: oatsId })
        .expect(404);

      const aliceWeek = await http
        .get('/api/meal-plans?weekStart=2027-01-04')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(aliceWeek.body).toHaveLength(1);
    } finally {
      await cleanup();
    }
  });

  it('should zero computedMacros when eatingOut is toggled on and restore them when toggled off', async () => {
    const { http, registerUser, cleanup } = await setup();

    try {
      const alice = await registerUser('Alice');
      const token = alice.accessToken;

      const oatsId = await createRecipe(http, token, makeOatsRecipePayload());
      const entry = await createEntry(http, token, { planDate: '2027-01-04', slot: 'breakfast', recipeId: oatsId });
      expect(entry.computedMacros).toEqual({ kcal: 240, proteinG: 9.8, carbsG: 37.8, fatG: 5.5 });

      const diningOut = await http
        .patch(`/api/meal-plans/${entry.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ eatingOut: true })
        .expect(200);
      expect(MealPlanEntryResponseSchema.parse(diningOut.body)).toMatchObject({
        eatingOut: true,
        computedMacros: { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 },
      });

      const homeAgain = await http
        .patch(`/api/meal-plans/${entry.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ eatingOut: false })
        .expect(200);
      expect(MealPlanEntryResponseSchema.parse(homeAgain.body).computedMacros).toEqual({
        kcal: 240,
        proteinG: 9.8,
        carbsG: 37.8,
        fatG: 5.5,
      });
    } finally {
      await cleanup();
    }
  });

  it('should repeat a day with replace and append semantics', async () => {
    const { http, registerUser, cleanup } = await setup();

    try {
      const alice = await registerUser('Alice');
      const token = alice.accessToken;

      await createEntry(http, token, { planDate: '2027-01-04', slot: 'breakfast', customLabel: 'Monday breakfast' });
      await createEntry(http, token, {
        planDate: '2027-01-04',
        slot: 'snack_other',
        customLabel: 'Monday snack',
        eatingOut: true,
      });
      await createEntry(http, token, { planDate: '2027-01-05', slot: 'breakfast', customLabel: 'Existing Tuesday' });

      const appended = await http
        .post('/api/meal-plans/repeat-day')
        .set('Authorization', `Bearer ${token}`)
        .send({ sourceDate: '2027-01-04', targetDate: '2027-01-05', mode: 'append' })
        .expect(200);
      const appendedBody: unknown[] = appended.body;
      const appendedEntries = appendedBody.map(item => MealPlanEntryResponseSchema.parse(item));
      expect(appendedEntries.map(entry => [entry.planDate, entry.slot, entry.customLabel]).sort()).toEqual([
        ['2027-01-05', 'breakfast', 'Existing Tuesday'],
        ['2027-01-05', 'breakfast', 'Monday breakfast'],
        ['2027-01-05', 'snack_other', 'Monday snack'],
      ]);

      const replaced = await http
        .post('/api/meal-plans/repeat-day')
        .set('Authorization', `Bearer ${token}`)
        .send({ sourceDate: '2027-01-04', targetDate: '2027-01-05', mode: 'replace' })
        .expect(200);
      const replacedBody: unknown[] = replaced.body;
      const replacedEntries = replacedBody.map(item => MealPlanEntryResponseSchema.parse(item));
      expect(replacedEntries.map(entry => [entry.planDate, entry.slot, entry.customLabel]).sort()).toEqual([
        ['2027-01-05', 'breakfast', 'Monday breakfast'],
        ['2027-01-05', 'snack_other', 'Monday snack'],
      ]);
      expect(replacedEntries.find(entry => entry.slot === 'snack_other')?.eatingOut).toBe(true);

      await http
        .post('/api/meal-plans/repeat-day')
        .set('Authorization', `Bearer ${token}`)
        .send({ sourceDate: '2027-01-04', targetDate: '2027-01-04', mode: 'replace' })
        .expect(400);

      await http
        .post('/api/meal-plans/repeat-day')
        .set('Authorization', `Bearer ${token}`)
        .send({ sourceDate: '04-01-2027', targetDate: '2027-01-05', mode: 'append' })
        .expect(400);

      const emptyRepeat = await http
        .post('/api/meal-plans/repeat-day')
        .set('Authorization', `Bearer ${token}`)
        .send({ sourceDate: '2027-02-01', targetDate: '2027-02-08', mode: 'replace' })
        .expect(200);
      expect(emptyRepeat.body).toEqual([]);
    } finally {
      await cleanup();
    }
  });

  it('should preserve customLabel on entries when the referenced recipe is deleted and keep live renames untouched', async () => {
    const { http, registerUser, cleanup } = await setup();

    try {
      const alice = await registerUser('Alice');
      const token = alice.accessToken;

      const oatsId = await createRecipe(http, token, makeOatsRecipePayload());
      const entry = await createEntry(http, token, { planDate: '2027-01-04', slot: 'breakfast', recipeId: oatsId });
      expect(entry.customLabel).toBeNull();

      await http
        .patch(`/api/recipes/${oatsId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ title: 'Overnight Berry Oats v2' })
        .expect(200);

      const afterRename = await http
        .get('/api/meal-plans?weekStart=2027-01-04')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(afterRename.body).toHaveLength(1);
      expect(afterRename.body[0]).toMatchObject({
        id: entry.id,
        recipeId: oatsId,
        customLabel: null,
        entryKind: 'recipe',
      });

      await http.delete(`/api/recipes/${oatsId}`).set('Authorization', `Bearer ${token}`).expect(204);

      const afterDelete = await http
        .get('/api/meal-plans?weekStart=2027-01-04')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(afterDelete.body).toHaveLength(1);
      const historyEntry = MealPlanEntryResponseSchema.parse(afterDelete.body[0]);
      expect(historyEntry).toMatchObject({
        id: entry.id,
        recipeId: null,
        entryKind: 'recipe',
        customLabel: 'Overnight Berry Oats v2',
        computedMacros: null,
      });
    } finally {
      await cleanup();
    }
  });
});
