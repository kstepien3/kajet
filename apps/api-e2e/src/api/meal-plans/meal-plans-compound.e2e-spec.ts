import { randomUUID } from 'node:crypto';

import { makeCreateRecipePayload, MealPlanEntryResponseSchema } from '@kajet/shared-contracts';

import { createEntry, createRecipe, makeOatsRecipePayload, setup } from './meal-plans-test-utils';

describe('MealPlans Compound Meal entries (E2E)', () => {
  it('should create a compound entry from recipe-linked, product-linked, and ad-hoc components with summed computedMacros', async () => {
    const { http, registerUser, prisma, cleanup } = await setup();

    try {
      const alice = await registerUser('Alice');
      const token = alice.accessToken;

      const oatsId = await createRecipe(http, token, makeOatsRecipePayload());
      const yogurt = await prisma.product.create({
        data: {
          source: 'personal',
          ownerUserId: alice.user.id,
          name: 'Greek Yogurt',
          aisle: 'dairy',
          kcalPer100: 59,
          proteinPer100: 10,
          carbsPer100: 3.6,
          fatPer100: 0.4,
          defaultUnit: 'g',
        },
      });

      const created = await createEntry(http, token, {
        planDate: '2027-01-04',
        slot: 'lunch_dinner',
        customLabel: 'Sunday goulash plate',
        components: [
          { id: 'comp-goulash', label: 'Beef Goulash', eatGrams: 250, recipeId: oatsId },
          {
            id: 'comp-yogurt',
            label: 'Greek Yogurt',
            eatGrams: 200,
            productId: yogurt.id,
            aisle: 'dairy',
            macrosPer100g: { kcal: 59, proteinG: 10, carbsG: 3.6, fatG: 0.4 },
          },
          {
            id: 'comp-slaw',
            label: 'Slaw',
            eatGrams: 30,
            macrosPer100g: { kcal: 304, proteinG: 0.3, carbsG: 82.4, fatG: 0 },
          },
        ],
      });

      expect(created).toMatchObject({
        userId: alice.user.id,
        recipeId: null,
        entryKind: 'compound',
        customLabel: 'Sunday goulash plate',
        cookPortions: 1,
        eatPortions: 1,
        eatUnit: 'portion',
        eatingOut: false,
        quickMacros: null,
        // Oats recipe per-portion {240, 9.8, 37.8, 5.5} @250g + yogurt {118, 20, 7.2, 0.8}
        // @200g + ad-hoc {91, 0.1, 24.7, 0} @30g.
        computedMacros: { kcal: 449, proteinG: 29.9, carbsG: 69.7, fatG: 6.3 },
      });
      expect(created.components).toHaveLength(3);
      expect(created.components?.[0]).toMatchObject({ id: 'comp-goulash', stepGrams: 25, recipeId: oatsId });
      expect(created.components?.[1]).toMatchObject({ id: 'comp-yogurt', productId: yogurt.id, aisle: 'dairy' });
    } finally {
      await cleanup();
    }
  });

  it('should update component grams via PATCH, recompute computedMacros, and leave cookPortions alone', async () => {
    const { http, registerUser, cleanup } = await setup();

    try {
      const alice = await registerUser('Alice');
      const token = alice.accessToken;

      const oatsId = await createRecipe(http, token, makeOatsRecipePayload());
      const entry = await createEntry(http, token, {
        planDate: '2027-01-04',
        slot: 'lunch_dinner',
        components: [
          { id: 'comp-goulash', label: 'Beef Goulash', eatGrams: 250, recipeId: oatsId },
          {
            id: 'comp-slaw',
            label: 'Slaw',
            eatGrams: 30,
            macrosPer100g: { kcal: 304, proteinG: 0.3, carbsG: 82.4, fatG: 0 },
          },
        ],
      });
      expect(entry.computedMacros).toEqual({ kcal: 331, proteinG: 9.9, carbsG: 62.5, fatG: 5.5 });

      const batched = await http
        .patch(`/api/meal-plans/${entry.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ cookPortions: 1.5 })
        .expect(200);
      expect(MealPlanEntryResponseSchema.parse(batched.body).computedMacros).toEqual({
        kcal: 331,
        proteinG: 9.9,
        carbsG: 62.5,
        fatG: 5.5,
      });

      const stepped = await http
        .patch(`/api/meal-plans/${entry.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({
          components: [
            { id: 'comp-goulash', label: 'Beef Goulash', eatGrams: 125, recipeId: oatsId },
            {
              id: 'comp-slaw',
              label: 'Slaw',
              eatGrams: 60,
              macrosPer100g: { kcal: 304, proteinG: 0.3, carbsG: 82.4, fatG: 0 },
            },
          ],
        })
        .expect(200);
      const steppedEntry = MealPlanEntryResponseSchema.parse(stepped.body);
      expect(steppedEntry.cookPortions).toBe(1.5);
      expect(steppedEntry.components?.[0]?.eatGrams).toBe(125);
      // Goulash {120, 4.9, 18.9, 2.8} @125g + slaw {182, 0.2, 49.4, 0} @60g.
      expect(steppedEntry.computedMacros).toEqual({ kcal: 302, proteinG: 5.1, carbsG: 68.3, fatG: 2.8 });
    } finally {
      await cleanup();
    }
  });

  it('should clone a compound entry on repeat-day with components and computedMacros intact', async () => {
    const { http, registerUser, cleanup } = await setup();

    try {
      const alice = await registerUser('Alice');
      const token = alice.accessToken;

      const oatsId = await createRecipe(http, token, makeOatsRecipePayload());
      await createEntry(http, token, {
        planDate: '2027-01-04',
        slot: 'lunch_dinner',
        customLabel: 'Monday plate',
        components: [
          { id: 'comp-goulash', label: 'Beef Goulash', eatGrams: 250, recipeId: oatsId },
          {
            id: 'comp-slaw',
            label: 'Slaw',
            eatGrams: 30,
            macrosPer100g: { kcal: 304, proteinG: 0.3, carbsG: 82.4, fatG: 0 },
          },
        ],
      });

      const repeated = await http
        .post('/api/meal-plans/repeat-day')
        .set('Authorization', `Bearer ${token}`)
        .send({ sourceDate: '2027-01-04', targetDate: '2027-01-05', mode: 'append' })
        .expect(200);
      const repeatedBody: unknown[] = repeated.body;
      const clones = repeatedBody.map(item => MealPlanEntryResponseSchema.parse(item));
      expect(clones).toHaveLength(1);
      const clone = clones[0];

      expect(clone).toMatchObject({
        planDate: '2027-01-05',
        entryKind: 'compound',
        customLabel: 'Monday plate',
        recipeId: null,
        computedMacros: { kcal: 331, proteinG: 9.9, carbsG: 62.5, fatG: 5.5 },
      });
      expect(clone.components).toHaveLength(2);
      expect(clone.components?.[0]).toMatchObject({ id: 'comp-goulash', eatGrams: 250, recipeId: oatsId });
    } finally {
      await cleanup();
    }
  });

  it('should zero computedMacros when eatingOut is toggled on a compound entry and restore them when toggled off', async () => {
    const { http, registerUser, cleanup } = await setup();

    try {
      const alice = await registerUser('Alice');
      const token = alice.accessToken;

      const oatsId = await createRecipe(http, token, makeOatsRecipePayload());
      const entry = await createEntry(http, token, {
        planDate: '2027-01-04',
        slot: 'lunch_dinner',
        components: [
          { id: 'comp-goulash', label: 'Beef Goulash', eatGrams: 250, recipeId: oatsId },
          {
            id: 'comp-slaw',
            label: 'Slaw',
            eatGrams: 30,
            macrosPer100g: { kcal: 304, proteinG: 0.3, carbsG: 82.4, fatG: 0 },
          },
        ],
      });
      expect(entry.computedMacros).toEqual({ kcal: 331, proteinG: 9.9, carbsG: 62.5, fatG: 5.5 });

      const diningOut = await http
        .patch(`/api/meal-plans/${entry.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ eatingOut: true })
        .expect(200);
      expect(MealPlanEntryResponseSchema.parse(diningOut.body).computedMacros).toEqual({
        kcal: 0,
        proteinG: 0,
        carbsG: 0,
        fatG: 0,
      });

      const homeAgain = await http
        .patch(`/api/meal-plans/${entry.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ eatingOut: false })
        .expect(200);
      expect(MealPlanEntryResponseSchema.parse(homeAgain.body).computedMacros).toEqual({
        kcal: 331,
        proteinG: 9.9,
        carbsG: 62.5,
        fatG: 5.5,
      });
    } finally {
      await cleanup();
    }
  });

  it('should reject compound components referencing a missing or foreign recipe or product on create and update', async () => {
    const { http, registerUser, prisma, cleanup } = await setup();

    try {
      const alice = await registerUser('Alice');
      const bob = await registerUser('Bob');
      const token = alice.accessToken;

      const oatsId = await createRecipe(http, token, makeOatsRecipePayload());
      const bobOatsId = await createRecipe(http, bob.accessToken, makeOatsRecipePayload());
      const bobYogurt = await prisma.product.create({
        data: {
          source: 'personal',
          ownerUserId: bob.user.id,
          name: "Bob's Yogurt",
          aisle: 'dairy',
          kcalPer100: 61,
          proteinPer100: 10,
          carbsPer100: 3.6,
          fatPer100: 0.4,
          defaultUnit: 'g',
        },
      });

      const foreignRecipe = {
        planDate: '2027-01-04',
        slot: 'lunch_dinner',
        components: [{ id: 'comp-1', label: "Bob's Goulash", eatGrams: 100, recipeId: bobOatsId }],
      };
      const foreignRecipeRes = await http
        .post('/api/meal-plans')
        .set('Authorization', `Bearer ${token}`)
        .send(foreignRecipe)
        .expect(404);
      expect(foreignRecipeRes.body.message).toContain('Recipe');

      const foreignProduct = {
        planDate: '2027-01-04',
        slot: 'lunch_dinner',
        components: [{ id: 'comp-1', label: "Bob's Yogurt", eatGrams: 100, productId: bobYogurt.id }],
      };
      const foreignProductRes = await http
        .post('/api/meal-plans')
        .set('Authorization', `Bearer ${token}`)
        .send(foreignProduct)
        .expect(404);
      expect(foreignProductRes.body.message).toContain('Product');

      await http
        .post('/api/meal-plans')
        .set('Authorization', `Bearer ${token}`)
        .send({
          planDate: '2027-01-04',
          slot: 'lunch_dinner',
          components: [{ id: 'comp-1', label: 'Ghost', eatGrams: 100, recipeId: randomUUID() }],
        })
        .expect(404);
      await http
        .post('/api/meal-plans')
        .set('Authorization', `Bearer ${token}`)
        .send({
          planDate: '2027-01-04',
          slot: 'lunch_dinner',
          components: [{ id: 'comp-1', label: 'Ghost', eatGrams: 100, productId: randomUUID() }],
        })
        .expect(404);

      const entry = await createEntry(http, token, {
        planDate: '2027-01-04',
        slot: 'lunch_dinner',
        components: [{ id: 'comp-goulash', label: 'Beef Goulash', eatGrams: 250, recipeId: oatsId }],
      });

      const updateRejection = await http
        .patch(`/api/meal-plans/${entry.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({
          components: [{ id: 'comp-1', label: "Bob's Goulash", eatGrams: 100, recipeId: bobOatsId }],
        })
        .expect(404);
      expect(updateRejection.body.message).toContain('Recipe');

      const untouched = await http
        .get('/api/meal-plans?weekStart=2027-01-04')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(untouched.body).toHaveLength(1);
      expect(MealPlanEntryResponseSchema.parse(untouched.body[0]).components).toEqual(entry.components);

      await http
        .patch(`/api/meal-plans/${entry.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ components: [{ id: 'comp-1', label: 'Ghost', eatGrams: 100, productId: randomUUID() }] })
        .expect(404);
    } finally {
      await cleanup();
    }
  });

  it('should sum only resolvable components and yield null computedMacros when none resolves', async () => {
    const { http, registerUser, cleanup } = await setup();

    try {
      const alice = await registerUser('Alice');
      const token = alice.accessToken;

      const mysteryId = await createRecipe(http, token, makeCreateRecipePayload({ title: 'Mystery Stew' }));

      const unresolved = await createEntry(http, token, {
        planDate: '2027-01-04',
        slot: 'supper',
        components: [{ id: 'comp-1', label: 'Mystery Stew', eatGrams: 200, recipeId: mysteryId }],
      });
      expect(unresolved.computedMacros).toBeNull();

      const partial = await createEntry(http, token, {
        planDate: '2027-01-04',
        slot: 'snack_other',
        components: [
          { id: 'comp-1', label: 'Mystery Stew', eatGrams: 200, recipeId: mysteryId },
          {
            id: 'comp-2',
            label: 'Crackers',
            eatGrams: 50,
            macrosPer100g: { kcal: 450, proteinG: 8, carbsG: 62, fatG: 18 },
          },
        ],
      });
      expect(partial.computedMacros).toEqual({ kcal: 225, proteinG: 4, carbsG: 31, fatG: 9 });
    } finally {
      await cleanup();
    }
  });
});
