import { MealPlanEntryResponseSchema, SuggestDayResponseSchema } from '@kajet/shared-contracts';

import { createEntry, seedSuggestionRecipe, setup, setUserModeAndGoal } from './meal-plans-test-utils';

const PLAN_DATE = '2027-01-04';

describe('MealPlans Suggest Day preview and apply (E2E)', () => {
  it('should preview a full replace day across all four slots with server-default portions', async () => {
    const context = await setup();
    const { http, registerUser, prisma, cleanup } = context;

    try {
      const alice = await registerUser('Alice');
      await setUserModeAndGoal(prisma, alice.user.id, 'macro', 2000);
      const ids = [
        await seedSuggestionRecipe(context, alice.accessToken, { title: 'Dish A', kcal: 300, baseServings: 1.3 }),
        await seedSuggestionRecipe(context, alice.accessToken, { title: 'Dish B', kcal: 400 }),
        await seedSuggestionRecipe(context, alice.accessToken, { title: 'Dish C', kcal: 500 }),
        await seedSuggestionRecipe(context, alice.accessToken, { title: 'Dish D', kcal: 600 }),
      ];

      const res = await http
        .post('/api/meal-plans/suggestions/day')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .send({ planDate: PLAN_DATE, mode: 'replace', seed: 0 })
        .expect(200);
      const body = SuggestDayResponseSchema.parse(res.body);

      expect(body).toMatchObject({
        planDate: PLAN_DATE,
        mode: 'replace',
        occupiedSlots: [],
        dailyKcalGoal: 2000,
      });
      expect(body.missingMacroSlots).toEqual([]);
      expect(body.picks).toHaveLength(4);
      expect(new Set(body.picks.map(pick => pick.recipeId))).toEqual(new Set(ids));
      expect(body.picks.every(pick => pick.eatPortions === 1 && pick.eatUnit === 'portion')).toBe(true);
      expect(body.picks.find(pick => pick.recipeId === ids[0])?.cookPortions).toBe(1.5);
      expect(body.totals.kcal).toBe(1800);
    } finally {
      await cleanup();
    }
  });

  it('should preview only empty slots for fill_empty and tailor picks to the remaining budget', async () => {
    const context = await setup();
    const { http, registerUser, prisma, cleanup } = context;

    try {
      const alice = await registerUser('Alice');
      await setUserModeAndGoal(prisma, alice.user.id, 'macro', 1000);
      const existingId = await seedSuggestionRecipe(context, alice.accessToken, {
        title: 'Heavy Breakfast',
        kcal: 900,
      });
      const nearBudgetId = await seedSuggestionRecipe(context, alice.accessToken, {
        title: 'Near Budget',
        kcal: 90,
      });
      await seedSuggestionRecipe(context, alice.accessToken, { title: 'Small Dish', kcal: 50 });
      await seedSuggestionRecipe(context, alice.accessToken, { title: 'Huge Dish', kcal: 950 });

      await createEntry(http, alice.accessToken, {
        planDate: PLAN_DATE,
        slot: 'breakfast',
        recipeId: existingId,
      });

      const res = await http
        .post('/api/meal-plans/suggestions/day')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .send({ planDate: PLAN_DATE, mode: 'fill_empty', seed: 0 })
        .expect(200);
      const body = SuggestDayResponseSchema.parse(res.body);

      expect(body.mode).toBe('fill_empty');
      expect(body.occupiedSlots).toEqual(['breakfast']);
      expect(body.picks.map(pick => pick.slot)).toEqual(['lunch_dinner', 'supper', 'snack_other']);
      expect(body.picks[0].recipeId).toBe(nearBudgetId);
      expect(body.picks[0].cookPortions).toBe(2);
      expect(body.totals.kcal).toBe(900 + body.picks.reduce((sum, pick) => sum + (pick.macros?.kcal ?? 0), 0));
      expect(body.dailyKcalGoal).toBe(1000);
    } finally {
      await cleanup();
    }
  });

  it('should exclude recipes already planned on the day from fill_empty preview picks', async () => {
    const context = await setup();
    const { http, registerUser, prisma, cleanup } = context;

    try {
      const alice = await registerUser('Alice');
      await setUserModeAndGoal(prisma, alice.user.id, 'macro', 1000);
      const plannedDish = await seedSuggestionRecipe(context, alice.accessToken, {
        title: 'Planned Dish',
        kcal: 300,
        defaultSlots: ['lunch_dinner'],
      });
      const freshDish = await seedSuggestionRecipe(context, alice.accessToken, { title: 'Fresh Dish', kcal: 300 });

      await createEntry(http, alice.accessToken, {
        planDate: PLAN_DATE,
        slot: 'breakfast',
        recipeId: plannedDish,
      });

      const res = await http
        .post('/api/meal-plans/suggestions/day')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .send({ planDate: PLAN_DATE, mode: 'fill_empty', seed: 0 })
        .expect(200);
      const body = SuggestDayResponseSchema.parse(res.body);

      expect(body.occupiedSlots).toEqual(['breakfast']);
      expect(body.picks).toHaveLength(1);
      expect(body.picks[0]).toMatchObject({ slot: 'lunch_dinner', recipeId: freshDish });
      expect(body.picks.map(pick => pick.recipeId)).not.toContain(plannedDish);
    } finally {
      await cleanup();
    }
  });

  it('should pass null goals in Simple Mode even when a daily kcal goal is set', async () => {
    const context = await setup();
    const { http, registerUser, prisma, cleanup } = context;

    try {
      const alice = await registerUser('Alice');
      await setUserModeAndGoal(prisma, alice.user.id, 'simple', 1500);
      for (const title of ['Dish A', 'Dish B', 'Dish C', 'Dish D']) {
        await seedSuggestionRecipe(context, alice.accessToken, { title, kcal: 300 });
      }

      const res = await http
        .post('/api/meal-plans/suggestions/day')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .send({ planDate: PLAN_DATE })
        .expect(200);
      const body = SuggestDayResponseSchema.parse(res.body);

      expect(body.mode).toBe('replace');
      expect(body.dailyKcalGoal).toBeNull();
      expect(body.picks).toHaveLength(4);
      expect(new Set(body.picks.map(pick => pick.recipeId)).size).toBe(4);
    } finally {
      await cleanup();
    }
  });

  it('should replace the day entries and store server-computed portions', async () => {
    const context = await setup();
    const { http, registerUser, cleanup } = context;

    try {
      const alice = await registerUser('Alice');
      const token = alice.accessToken;
      const dishA = await seedSuggestionRecipe(context, token, { title: 'Dish A', kcal: 300, baseServings: 1.3 });
      const dishB = await seedSuggestionRecipe(context, token, { title: 'Dish B', kcal: 400, baseServings: 2.4 });

      await createEntry(http, token, { planDate: PLAN_DATE, slot: 'breakfast', customLabel: 'Old breakfast' });
      await createEntry(http, token, { planDate: PLAN_DATE, slot: 'supper', customLabel: 'Old supper' });

      const res = await http
        .post('/api/meal-plans/suggestions/day/apply')
        .set('Authorization', `Bearer ${token}`)
        .send({
          planDate: PLAN_DATE,
          mode: 'replace',
          picks: [
            { slot: 'breakfast', recipeId: dishA },
            { slot: 'lunch_dinner', recipeId: dishB },
          ],
        })
        .expect(200);
      const entries = res.body.map((item: unknown) => MealPlanEntryResponseSchema.parse(item));

      expect(entries).toHaveLength(2);
      expect(entries.map(entry => [entry.slot, entry.recipeId])).toEqual([
        ['breakfast', dishA],
        ['lunch_dinner', dishB],
      ]);
      expect(entries[0]).toMatchObject({
        entryKind: 'recipe',
        cookPortions: 1.5,
        eatPortions: 1,
        eatUnit: 'portion',
        eatingOut: false,
        customLabel: null,
      });
      expect(entries[1].cookPortions).toBe(2.5);

      const weekRes = await http
        .get(`/api/meal-plans?weekStart=${PLAN_DATE}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(weekRes.body).toHaveLength(2);
    } finally {
      await cleanup();
    }
  });

  it('should skip slots occupied concurrently in fill_empty mode', async () => {
    const context = await setup();
    const { http, registerUser, cleanup } = context;

    try {
      const alice = await registerUser('Alice');
      const token = alice.accessToken;
      const dishA = await seedSuggestionRecipe(context, token, { title: 'Dish A', kcal: 300 });
      const dishB = await seedSuggestionRecipe(context, token, { title: 'Dish B', kcal: 400 });
      const occupier = await seedSuggestionRecipe(context, token, { title: 'Occupier', kcal: 200 });

      await http
        .post('/api/meal-plans/suggestions/day')
        .set('Authorization', `Bearer ${token}`)
        .send({ planDate: PLAN_DATE, mode: 'fill_empty' })
        .expect(200);

      const concurrent = await createEntry(http, token, {
        planDate: PLAN_DATE,
        slot: 'breakfast',
        recipeId: occupier,
      });

      const res = await http
        .post('/api/meal-plans/suggestions/day/apply')
        .set('Authorization', `Bearer ${token}`)
        .send({
          planDate: PLAN_DATE,
          mode: 'fill_empty',
          picks: [
            { slot: 'breakfast', recipeId: dishA },
            { slot: 'supper', recipeId: dishB },
          ],
        })
        .expect(200);
      const entries = res.body.map((item: unknown) => MealPlanEntryResponseSchema.parse(item));

      expect(entries).toHaveLength(2);
      expect(entries[0]).toMatchObject({ id: concurrent.id, slot: 'breakfast', recipeId: occupier });
      expect(entries[1]).toMatchObject({ slot: 'supper', recipeId: dishB });
    } finally {
      await cleanup();
    }
  });

  it('should 404 on a foreign recipeId and leave the day untouched', async () => {
    const context = await setup();
    const { http, registerUser, cleanup } = context;

    try {
      const alice = await registerUser('Alice');
      const bob = await registerUser('Bob');
      const token = alice.accessToken;
      const dishA = await seedSuggestionRecipe(context, token, { title: 'Dish A', kcal: 300 });
      const foreignDish = await seedSuggestionRecipe(context, bob.accessToken, { title: 'Bob Dish', kcal: 400 });

      const existing = await createEntry(http, token, {
        planDate: PLAN_DATE,
        slot: 'supper',
        customLabel: 'Kept supper',
      });

      const res = await http
        .post('/api/meal-plans/suggestions/day/apply')
        .set('Authorization', `Bearer ${token}`)
        .send({
          planDate: PLAN_DATE,
          mode: 'replace',
          picks: [
            { slot: 'breakfast', recipeId: dishA },
            { slot: 'supper', recipeId: foreignDish },
          ],
        })
        .expect(404);
      expect(res.body.message).toContain('Recipe');

      const weekRes = await http
        .get(`/api/meal-plans?weekStart=${PLAN_DATE}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      const entries = weekRes.body.map((item: unknown) => MealPlanEntryResponseSchema.parse(item));
      expect(entries).toHaveLength(1);
      expect(entries[0].id).toBe(existing.id);
    } finally {
      await cleanup();
    }
  });

  it('should reject empty or duplicate-slot picks', async () => {
    const context = await setup();
    const { http, registerUser, cleanup } = context;

    try {
      const alice = await registerUser('Alice');
      const token = alice.accessToken;
      const dishA = await seedSuggestionRecipe(context, token, { title: 'Dish A', kcal: 300 });

      await http
        .post('/api/meal-plans/suggestions/day/apply')
        .set('Authorization', `Bearer ${token}`)
        .send({ planDate: PLAN_DATE, picks: [] })
        .expect(400);

      await http
        .post('/api/meal-plans/suggestions/day/apply')
        .set('Authorization', `Bearer ${token}`)
        .send({
          planDate: PLAN_DATE,
          picks: [
            { slot: 'breakfast', recipeId: dishA },
            { slot: 'breakfast', recipeId: dishA },
          ],
        })
        .expect(400);
    } finally {
      await cleanup();
    }
  });
});
