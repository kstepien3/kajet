import { randomUUID } from 'node:crypto';

import { SlotSuggestionResponseSchema } from '@kajet/shared-contracts';

import { createEntry, seedSuggestionRecipe, setup } from './meal-plans-test-utils';

const PLAN_DATE = '2027-01-04';

describe('MealPlans Slot Suggestions (E2E)', () => {
  it('should enforce 401 when unauthenticated on all suggestion endpoints', async () => {
    const { http, cleanup } = await setup();

    try {
      await http.get(`/api/meal-plans/suggestions/slot?date=${PLAN_DATE}&slot=breakfast`).expect(401);
      await http.get(`/api/meal-plans/suggestions/lighter?entryId=${randomUUID()}`).expect(401);
      await http.post('/api/meal-plans/suggestions/day').send({ planDate: PLAN_DATE }).expect(401);
      await http
        .post('/api/meal-plans/suggestions/day/apply')
        .send({ planDate: PLAN_DATE, picks: [{ slot: 'breakfast', recipeId: randomUUID() }] })
        .expect(401);
    } finally {
      await cleanup();
    }
  });

  it('should fall back to all owned recipes when fewer than 3 match the slot', async () => {
    const context = await setup();
    const { http, registerUser, cleanup } = context;

    try {
      const alice = await registerUser('Alice');
      await seedSuggestionRecipe(context, alice.accessToken, {
        title: 'Berry Oats',
        kcal: 400,
        defaultSlots: ['breakfast'],
      });
      await seedSuggestionRecipe(context, alice.accessToken, {
        title: 'Village Omelette',
        kcal: 350,
        defaultSlots: ['breakfast'],
      });

      const res = await http
        .get(`/api/meal-plans/suggestions/slot?date=${PLAN_DATE}&slot=lunch_dinner`)
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .expect(200);
      const body = SlotSuggestionResponseSchema.parse(res.body);

      expect(body).toMatchObject({ planDate: PLAN_DATE, slot: 'lunch_dinner', usedFallback: true });
      expect(body.items).toHaveLength(2);
      expect(body.items.every(item => item.matchesSlot === false)).toBe(true);
    } finally {
      await cleanup();
    }
  });

  it('should keep the slot-matching pool and skip the fallback when at least 3 recipes match', async () => {
    const context = await setup();
    const { http, registerUser, cleanup } = context;

    try {
      const alice = await registerUser('Alice');
      await seedSuggestionRecipe(context, alice.accessToken, {
        title: 'Berry Oats',
        kcal: 400,
        defaultSlots: ['breakfast'],
      });
      for (const title of ['Lentil Soup', 'Chili con Carne', 'Fish Stew']) {
        await seedSuggestionRecipe(context, alice.accessToken, {
          title,
          kcal: 300,
          defaultSlots: ['lunch_dinner'],
        });
      }

      const res = await http
        .get(`/api/meal-plans/suggestions/slot?date=${PLAN_DATE}&slot=lunch_dinner`)
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .expect(200);
      const body = SlotSuggestionResponseSchema.parse(res.body);

      expect(body.usedFallback).toBe(false);
      expect(body.items).toHaveLength(3);
      expect(body.items.map(item => item.title).sort()).toEqual(['Chili con Carne', 'Fish Stew', 'Lentil Soup']);
      expect(body.items.every(item => item.matchesSlot)).toBe(true);
    } finally {
      await cleanup();
    }
  });

  it('should rank never-planned recipes first, then the 3-day window, then already-planned-today', async () => {
    const context = await setup();
    const { http, registerUser, cleanup } = context;

    try {
      const alice = await registerUser('Alice');
      const freshId = await seedSuggestionRecipe(context, alice.accessToken, {
        title: 'Fresh Bowl',
        kcal: 300,
        defaultSlots: ['breakfast'],
      });
      const recentId = await seedSuggestionRecipe(context, alice.accessToken, {
        title: 'Recent Bowl',
        kcal: 300,
        defaultSlots: ['breakfast'],
      });
      const todayId = await seedSuggestionRecipe(context, alice.accessToken, {
        title: 'Today Bowl',
        kcal: 300,
        defaultSlots: ['breakfast'],
      });

      await createEntry(http, alice.accessToken, { planDate: '2027-01-02', slot: 'supper', recipeId: recentId });
      await createEntry(http, alice.accessToken, { planDate: PLAN_DATE, slot: 'supper', recipeId: todayId });

      const res = await http
        .get(`/api/meal-plans/suggestions/slot?date=${PLAN_DATE}&slot=breakfast`)
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .expect(200);
      const body = SlotSuggestionResponseSchema.parse(res.body);

      expect(body.items.map(item => item.recipeId)).toEqual([freshId, recentId, todayId]);
      expect(body.items.map(item => [item.recipeId, item.alreadyPlannedToday, item.recentlyPlannedDaysAgo])).toEqual([
        [freshId, false, null],
        [recentId, false, 2],
        [todayId, true, null],
      ]);
    } finally {
      await cleanup();
    }
  });

  it('should return a deterministic order for the same seed and honor limit', async () => {
    const context = await setup();
    const { http, registerUser, cleanup } = context;

    try {
      const alice = await registerUser('Alice');
      for (const title of ['Snack A', 'Snack B', 'Snack C', 'Snack D']) {
        await seedSuggestionRecipe(context, alice.accessToken, {
          title,
          kcal: 200,
          defaultSlots: ['snack_other'],
        });
      }

      const fetchWithSeed = async (seed: number, limit: number) => {
        const res = await http
          .get(`/api/meal-plans/suggestions/slot?date=${PLAN_DATE}&slot=snack_other&seed=${seed}&limit=${limit}`)
          .set('Authorization', `Bearer ${alice.accessToken}`)
          .expect(200);
        return SlotSuggestionResponseSchema.parse(res.body);
      };

      const first = await fetchWithSeed(7, 4);
      const second = await fetchWithSeed(7, 4);
      expect(second.items.map(item => item.recipeId)).toEqual(first.items.map(item => item.recipeId));
      expect(first.items).toHaveLength(4);

      const limited = await fetchWithSeed(7, 2);
      expect(limited.items.map(item => item.recipeId)).toEqual(first.items.slice(0, 2).map(item => item.recipeId));
    } finally {
      await cleanup();
    }
  });

  it("should never leak another member's recipes into the suggestions", async () => {
    const context = await setup();
    const { http, registerUser, cleanup } = context;

    try {
      const alice = await registerUser('Alice');
      const bob = await registerUser('Bob');
      const aliceRecipe = await seedSuggestionRecipe(context, alice.accessToken, {
        title: 'Alice Oats',
        kcal: 400,
        defaultSlots: ['breakfast'],
      });
      await seedSuggestionRecipe(context, bob.accessToken, {
        title: 'Bob Omelette',
        kcal: 350,
        defaultSlots: ['breakfast'],
      });

      const res = await http
        .get(`/api/meal-plans/suggestions/slot?date=${PLAN_DATE}&slot=breakfast`)
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .expect(200);
      const body = SlotSuggestionResponseSchema.parse(res.body);

      expect(body.items.map(item => item.recipeId)).toEqual([aliceRecipe]);
    } finally {
      await cleanup();
    }
  });
});
