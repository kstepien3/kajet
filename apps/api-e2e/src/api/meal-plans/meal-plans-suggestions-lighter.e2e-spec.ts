import { randomUUID } from 'node:crypto';

import { LighterSwapResponseSchema } from '@kajet/shared-contracts';

import { createEntry, seedSuggestionRecipe, setup, setUserModeAndGoal } from './meal-plans-test-utils';

const PLAN_DATE = '2027-01-04';

describe('MealPlans Lighter Swap Suggestions (E2E)', () => {
  it('should rank lighter candidates with self-reduction, strict exclusion, and goal fit', async () => {
    const context = await setup();
    const { http, registerUser, prisma, cleanup } = context;

    try {
      const alice = await registerUser('Alice');
      await setUserModeAndGoal(prisma, alice.user.id, 'macro', 1000);

      const heavyId = await seedSuggestionRecipe(context, alice.accessToken, { title: 'Heavy Plate', kcal: 400 });
      const lightId = await seedSuggestionRecipe(context, alice.accessToken, { title: 'Light Bowl', kcal: 300 });
      const nearId = await seedSuggestionRecipe(context, alice.accessToken, { title: 'Near Plate', kcal: 1100 });
      await seedSuggestionRecipe(context, alice.accessToken, { title: 'Equal Plate', kcal: 1200 });
      await seedSuggestionRecipe(context, alice.accessToken, { title: 'Heavier Plate', kcal: 1300 });
      await seedSuggestionRecipe(context, alice.accessToken, { title: 'Mystery Plate', kcal: null });

      const heavy = await createEntry(http, alice.accessToken, {
        planDate: PLAN_DATE,
        slot: 'lunch_dinner',
        recipeId: heavyId,
        eatPortions: 3,
      });
      await createEntry(http, alice.accessToken, { planDate: PLAN_DATE, slot: 'breakfast', recipeId: lightId });

      const res = await http
        .get(`/api/meal-plans/suggestions/lighter?entryId=${heavy.id}`)
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .expect(200);
      const body = LighterSwapResponseSchema.parse(res.body);

      expect(body).toMatchObject({
        targetEntryId: heavy.id,
        targetSlot: 'lunch_dinner',
        targetRecipeId: heavyId,
        targetTitle: 'Heavy Plate',
        currentKcal: 1200,
        dailyKcal: 1500,
        dailyKcalGoal: 1000,
        overKcal: 500,
      });
      expect(
        body.candidates.map(candidate => [
          candidate.kind,
          candidate.recipeId,
          candidate.kcalSaved,
          candidate.fitsDailyGoal,
        ])
      ).toEqual([
        ['recipe', lightId, 900, true],
        ['self_reduction', heavyId, 800, true],
        ['recipe', nearId, 100, false],
      ]);
      expect(body.candidates.every(candidate => candidate.eatPortions === 1 && candidate.eatUnit === 'portion')).toBe(
        true
      );
    } finally {
      await cleanup();
    }
  });

  it('should omit the self-reduction candidate when the eat multiplier is <= 1', async () => {
    const context = await setup();
    const { http, registerUser, prisma, cleanup } = context;

    try {
      const alice = await registerUser('Alice');
      await setUserModeAndGoal(prisma, alice.user.id, 'macro', 1000);

      const heavyId = await seedSuggestionRecipe(context, alice.accessToken, { title: 'Heavy Plate', kcal: 400 });
      const heavy = await createEntry(http, alice.accessToken, {
        planDate: PLAN_DATE,
        slot: 'lunch_dinner',
        recipeId: heavyId,
        eatPortions: 1,
      });

      const res = await http
        .get(`/api/meal-plans/suggestions/lighter?entryId=${heavy.id}`)
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .expect(200);
      const body = LighterSwapResponseSchema.parse(res.body);

      expect(body.currentKcal).toBe(400);
      expect(body.candidates.some(candidate => candidate.kind === 'self_reduction')).toBe(false);
    } finally {
      await cleanup();
    }
  });

  it('should 404 when the target entry is missing or owned by another member', async () => {
    const context = await setup();
    const { http, registerUser, cleanup } = context;

    try {
      const alice = await registerUser('Alice');
      const bob = await registerUser('Bob');
      const bobRecipe = await seedSuggestionRecipe(context, bob.accessToken, { title: 'Bob Plate', kcal: 400 });
      const bobEntry = await createEntry(http, bob.accessToken, {
        planDate: PLAN_DATE,
        slot: 'lunch_dinner',
        recipeId: bobRecipe,
      });

      await http
        .get(`/api/meal-plans/suggestions/lighter?entryId=${randomUUID()}`)
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .expect(404);
      await http
        .get(`/api/meal-plans/suggestions/lighter?entryId=${bobEntry.id}`)
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .expect(404);
    } finally {
      await cleanup();
    }
  });

  it('should 400 for eating-out, compound, quick, deleted-recipe, and null-macro targets', async () => {
    const context = await setup();
    const { http, registerUser, prisma, cleanup } = context;

    try {
      const alice = await registerUser('Alice');
      const recipeId = await seedSuggestionRecipe(context, alice.accessToken, { title: 'Alice Plate', kcal: 400 });

      const eatingOut = await createEntry(http, alice.accessToken, {
        planDate: PLAN_DATE,
        slot: 'breakfast',
        recipeId,
        eatingOut: true,
      });
      await http
        .get(`/api/meal-plans/suggestions/lighter?entryId=${eatingOut.id}`)
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .expect(400);

      const compound = await createEntry(http, alice.accessToken, {
        planDate: PLAN_DATE,
        slot: 'lunch_dinner',
        customLabel: 'Goulash plate',
        components: [
          {
            id: 'comp-1',
            label: 'Slaw',
            eatGrams: 30,
            macrosPer100g: { kcal: 304, proteinG: 0.3, carbsG: 82.4, fatG: 0 },
          },
        ],
      });
      await http
        .get(`/api/meal-plans/suggestions/lighter?entryId=${compound.id}`)
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .expect(400);

      const quick = await createEntry(http, alice.accessToken, {
        planDate: PLAN_DATE,
        slot: 'supper',
        quickMacros: { kcal: 100, proteinG: 1, carbsG: 2, fatG: 3 },
      });
      await http
        .get(`/api/meal-plans/suggestions/lighter?entryId=${quick.id}`)
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .expect(400);

      const history = await createEntry(http, alice.accessToken, {
        planDate: PLAN_DATE,
        slot: 'snack_other',
        recipeId,
        customLabel: 'Deleted dish',
      });
      await prisma.recipe.delete({ where: { id: recipeId } });
      await http
        .get(`/api/meal-plans/suggestions/lighter?entryId=${history.id}`)
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .expect(400);

      const noMacrosId = await seedSuggestionRecipe(context, alice.accessToken, { title: 'Mystery Plate', kcal: null });
      const noMacros = await createEntry(http, alice.accessToken, {
        planDate: PLAN_DATE,
        slot: 'breakfast',
        recipeId: noMacrosId,
      });
      await http
        .get(`/api/meal-plans/suggestions/lighter?entryId=${noMacros.id}`)
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .expect(400);
    } finally {
      await cleanup();
    }
  });
});
