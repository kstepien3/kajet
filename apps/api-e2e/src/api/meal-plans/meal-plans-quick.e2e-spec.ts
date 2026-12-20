import { ProductResponseSchema } from '@kajet/shared-contracts';

import { createEntry, createRecipe, makeOatsRecipePayload, setup } from './meal-plans-test-utils';

const QUICK_MACROS = { kcal: 250, proteinG: 10, carbsG: 30, fatG: 8 };

describe('MealPlans Quick Kcal and saveQuickAsProduct (E2E)', () => {
  it('should create Quick Kcal entries persisting their macros snapshot as computedMacros', async () => {
    const { http, registerUser, cleanup } = await setup();

    try {
      const alice = await registerUser('Alice');
      const token = alice.accessToken;

      const created = await createEntry(http, token, {
        planDate: '2027-01-04',
        slot: 'snack_other',
        customLabel: 'Protein bar',
        quickMacros: QUICK_MACROS,
      });
      expect(created).toMatchObject({
        userId: alice.user.id,
        recipeId: null,
        entryKind: 'quick',
        customLabel: 'Protein bar',
        quickMacros: QUICK_MACROS,
        components: null,
        computedMacros: QUICK_MACROS,
      });

      const eatenOut = await http
        .patch(`/api/meal-plans/${created.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ eatingOut: true })
        .expect(200);
      expect(eatenOut.body).toMatchObject({ computedMacros: { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 } });

      const edited = await http
        .patch(`/api/meal-plans/${created.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ eatingOut: false, quickMacros: { kcal: 300, proteinG: 12, carbsG: 32, fatG: 9 } })
        .expect(200);
      expect(edited.body).toMatchObject({
        entryKind: 'quick',
        quickMacros: { kcal: 300, proteinG: 12, carbsG: 32, fatG: 9 },
        computedMacros: { kcal: 300, proteinG: 12, carbsG: 32, fatG: 9 },
      });

      await http
        .patch(`/api/meal-plans/${created.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ saveQuickAsProduct: true })
        .expect(400);

      const listed = await http
        .get('/api/meal-plans?weekStart=2027-01-04')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      const body: unknown[] = listed.body;
      expect(body).toHaveLength(1);
    } finally {
      await cleanup();
    }
  });

  it('should atomically snapshot saveQuickAsProduct into a personal Product with pcs/100 per-serving mapping', async () => {
    const { http, registerUser, prisma, cleanup } = await setup();

    try {
      const alice = await registerUser('Alice');
      const token = alice.accessToken;

      const created = await createEntry(http, token, {
        planDate: '2027-01-04',
        slot: 'snack_other',
        customLabel: 'Drożdżówka',
        quickMacros: QUICK_MACROS,
        saveQuickAsProduct: true,
      });
      expect(created).toMatchObject({ entryKind: 'quick', quickMacros: QUICK_MACROS, computedMacros: QUICK_MACROS });

      const list = await http.get('/api/products').set('Authorization', `Bearer ${token}`).expect(200);
      const body: unknown[] = list.body;
      expect(body).toHaveLength(1);
      const saved = ProductResponseSchema.parse(body[0]);
      expect(saved).toMatchObject({
        name: 'Drożdżówka',
        brand: null,
        aisle: 'other',
        source: 'personal',
        defaultUnit: 'pcs',
        gramsPerPiece: 100,
        // gramsPerPiece 100 makes the per-100g snapshot identical to the per-serving Quick Kcal macros.
        macrosPer100g: QUICK_MACROS,
      });

      const stored = await prisma.product.findUniqueOrThrow({ where: { id: saved.id } });
      expect(stored.ownerUserId).toBe(alice.user.id);
      expect(stored.kcalPer100).toBe(QUICK_MACROS.kcal);
      expect(stored.gramsPerPiece).toBe(100);
    } finally {
      await cleanup();
    }
  });

  it('should reject saveQuickAsProduct guards without creating any product', async () => {
    const { http, registerUser, prisma, cleanup } = await setup();

    try {
      const alice = await registerUser('Alice');
      const token = alice.accessToken;

      await http
        .post('/api/meal-plans')
        .set('Authorization', `Bearer ${token}`)
        .send({ planDate: '2027-01-04', slot: 'snack_other', customLabel: 'Drożdżówka', saveQuickAsProduct: true })
        .expect(400);

      await http
        .post('/api/meal-plans')
        .set('Authorization', `Bearer ${token}`)
        .send({ planDate: '2027-01-04', slot: 'snack_other', quickMacros: QUICK_MACROS, saveQuickAsProduct: true })
        .expect(400);

      const productCount = await prisma.product.count({ where: { ownerUserId: alice.user.id } });
      const entryCount = await prisma.mealPlanEntry.count({ where: { userId: alice.user.id } });
      expect(productCount).toBe(0);
      expect(entryCount).toBe(0);
    } finally {
      await cleanup();
    }
  });

  it('should roll the saved Product back when the entry write fails inside the transaction', async () => {
    const { http, registerUser, prisma, cleanup } = await setup();

    try {
      const alice = await registerUser('Alice');
      const token = alice.accessToken;

      // A real CHECK constraint makes the entry INSERT fail after the Product INSERT
      // already ran inside the transaction: the rollback must leave no orphan Product.
      // The IF EXISTS drop keeps the probe idempotent across crashed runs.
      await prisma.$executeRaw`ALTER TABLE meal_plan_entries DROP CONSTRAINT IF EXISTS e2e_orphan_probe_check`;
      await prisma.$executeRaw`ALTER TABLE meal_plan_entries ADD CONSTRAINT e2e_orphan_probe_check CHECK (custom_label <> 'E2E Orphan Probe')`;

      let resStatus = 0;
      try {
        const res = await http.post('/api/meal-plans').set('Authorization', `Bearer ${token}`).send({
          planDate: '2027-01-04',
          slot: 'snack_other',
          customLabel: 'E2E Orphan Probe',
          quickMacros: QUICK_MACROS,
          saveQuickAsProduct: true,
        });
        resStatus = res.status;
      } finally {
        await prisma.$executeRaw`ALTER TABLE meal_plan_entries DROP CONSTRAINT e2e_orphan_probe_check`;
      }
      expect(resStatus).toBeGreaterThanOrEqual(400);

      const productCount = await prisma.product.count({ where: { ownerUserId: alice.user.id } });
      const entryCount = await prisma.mealPlanEntry.count({ where: { userId: alice.user.id } });
      expect(productCount).toBe(0);
      expect(entryCount).toBe(0);
    } finally {
      await cleanup();
    }
  });

  it('should enforce strict XOR across quickMacros and the other entry shapes', async () => {
    const { http, registerUser, cleanup } = await setup();

    try {
      const alice = await registerUser('Alice');
      const token = alice.accessToken;
      const oatsId = await createRecipe(http, token, makeOatsRecipePayload());

      await http
        .post('/api/meal-plans')
        .set('Authorization', `Bearer ${token}`)
        .send({ planDate: '2027-01-04', slot: 'snack_other', recipeId: oatsId, quickMacros: QUICK_MACROS })
        .expect(400);

      await http
        .post('/api/meal-plans')
        .set('Authorization', `Bearer ${token}`)
        .send({
          planDate: '2027-01-04',
          slot: 'snack_other',
          components: [{ id: 'comp-1', label: 'Oats', eatGrams: 100, recipeId: oatsId }],
          quickMacros: QUICK_MACROS,
        })
        .expect(400);
    } finally {
      await cleanup();
    }
  });

  it('should copy Quick Kcal entries on repeat-day without re-saving their product', async () => {
    const { http, registerUser, prisma, cleanup } = await setup();

    try {
      const alice = await registerUser('Alice');
      const token = alice.accessToken;

      await createEntry(http, token, {
        planDate: '2027-01-04',
        slot: 'snack_other',
        customLabel: 'Drożdżówka',
        quickMacros: QUICK_MACROS,
        saveQuickAsProduct: true,
      });

      const repeated = await http
        .post('/api/meal-plans/repeat-day')
        .set('Authorization', `Bearer ${token}`)
        .send({ sourceDate: '2027-01-04', targetDate: '2027-01-05', mode: 'append' })
        .expect(200);
      const body: unknown[] = repeated.body;
      expect(body).toHaveLength(1);
      expect(body[0]).toMatchObject({
        planDate: '2027-01-05',
        entryKind: 'quick',
        customLabel: 'Drożdżówka',
        quickMacros: QUICK_MACROS,
        computedMacros: QUICK_MACROS,
      });

      const productCount = await prisma.product.count({ where: { ownerUserId: alice.user.id } });
      expect(productCount).toBe(1);
    } finally {
      await cleanup();
    }
  });
});
