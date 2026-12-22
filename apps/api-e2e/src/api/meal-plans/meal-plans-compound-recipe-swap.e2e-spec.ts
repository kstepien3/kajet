import { MealPlanEntryResponseSchema } from '@kajet/shared-contracts';

import { createEntry, seedSuggestionRecipe, setup } from './meal-plans-test-utils';

const PLAN_DATE = '2027-01-04';

const SLAW_COMPONENT = {
  id: 'comp-1',
  label: 'Slaw',
  eatGrams: 30,
  macrosPer100g: { kcal: 304, proteinG: 0.3, carbsG: 82.4, fatG: 0 },
};

describe('MealPlans Compound -> Recipe swap (E2E)', () => {
  it('should convert a Compound Meal entry to a Recipe entry clearing components and customLabel', async () => {
    const context = await setup();
    const { http, registerUser, cleanup } = context;

    try {
      const alice = await registerUser('Alice');
      const token = alice.accessToken;
      const recipeId = await seedSuggestionRecipe(context, token, { title: 'Beef Goulash', kcal: 400 });

      const compound = await createEntry(http, token, {
        planDate: PLAN_DATE,
        slot: 'lunch_dinner',
        customLabel: 'Sunday goulash plate',
        components: [SLAW_COMPONENT],
      });
      expect(compound.entryKind).toBe('compound');

      const res = await http
        .patch(`/api/meal-plans/${compound.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ recipeId, components: null, customLabel: null })
        .expect(200);
      const updated = MealPlanEntryResponseSchema.parse(res.body);

      expect(updated).toMatchObject({
        id: compound.id,
        entryKind: 'recipe',
        recipeId,
        components: null,
        customLabel: null,
      });
    } finally {
      await cleanup();
    }
  });

  it('should reject a Compound -> Recipe swap onto a foreign recipeId', async () => {
    const context = await setup();
    const { http, registerUser, cleanup } = context;

    try {
      const alice = await registerUser('Alice');
      const bob = await registerUser('Bob');
      const bobRecipe = await seedSuggestionRecipe(context, bob.accessToken, { title: 'Bob Goulash', kcal: 400 });

      const compound = await createEntry(http, alice.accessToken, {
        planDate: PLAN_DATE,
        slot: 'lunch_dinner',
        customLabel: 'Sunday goulash plate',
        components: [SLAW_COMPONENT],
      });

      const res = await http
        .patch(`/api/meal-plans/${compound.id}`)
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .send({ recipeId: bobRecipe, components: null, customLabel: null })
        .expect(404);
      expect(res.body.message).toContain('Recipe');
    } finally {
      await cleanup();
    }
  });
});
