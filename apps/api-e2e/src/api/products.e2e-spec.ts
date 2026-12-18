import { buildSwaggerDocument } from '@core/index';
import { ProductResponseSchema } from '@kajet/shared-contracts';

import { setup } from './meal-plans/meal-plans-test-utils';

async function seedProduct(
  prisma: Awaited<ReturnType<typeof setup>>['prisma'],
  data: {
    ownerUserId: string | null;
    name: string;
    brand?: string;
    aisle?: 'dairy' | 'bakery' | 'beverages' | 'other';
    defaultUnit?: 'g' | 'pcs';
    gramsPerPiece?: number | null;
    kcalPer100: number;
    proteinPer100: number;
    carbsPer100: number;
    fatPer100: number;
  }
): Promise<string> {
  const product = await prisma.product.create({
    data: {
      source: 'personal',
      ownerUserId: data.ownerUserId,
      name: data.name,
      brand: data.brand ?? null,
      aisle: data.aisle ?? 'other',
      defaultUnit: data.defaultUnit ?? 'g',
      gramsPerPiece: data.gramsPerPiece ?? null,
      kcalPer100: data.kcalPer100,
      proteinPer100: data.proteinPer100,
      carbsPer100: data.carbsPer100,
      fatPer100: data.fatPer100,
    },
  });
  return product.id;
}

describe('Products personal read seam (E2E)', () => {
  it('should enforce 401 when unauthenticated', async () => {
    const { http, cleanup } = await setup();

    try {
      await http.get('/api/products').expect(401);
    } finally {
      await cleanup();
    }
  });

  it('should list only the authenticated Member own products, ordered by name, with per-100g macros folded into macrosPer100g', async () => {
    const { http, registerUser, prisma, cleanup } = await setup();
    const seededProductIds: string[] = [];

    try {
      const alice = await registerUser('Alice');
      const bob = await registerUser('Bob');

      seededProductIds.push(
        await seedProduct(prisma, {
          ownerUserId: alice.user.id,
          name: 'Greek Yogurt',
          aisle: 'dairy',
          kcalPer100: 59,
          proteinPer100: 10,
          carbsPer100: 3.6,
          fatPer100: 0.4,
        }),
        await seedProduct(prisma, {
          ownerUserId: alice.user.id,
          name: 'Sourdough Bread',
          brand: 'Oak Farm',
          aisle: 'bakery',
          defaultUnit: 'pcs',
          gramsPerPiece: 45,
          kcalPer100: 265,
          proteinPer100: 9,
          carbsPer100: 49,
          fatPer100: 1.5,
        }),
        await seedProduct(prisma, {
          ownerUserId: bob.user.id,
          name: "Bob's Oat Drink",
          aisle: 'beverages',
          kcalPer100: 47,
          proteinPer100: 1,
          carbsPer100: 7,
          fatPer100: 1.5,
        }),
        // An unowned (household/catalog-style) row must never leak into a Member list.
        await seedProduct(prisma, {
          ownerUserId: null,
          name: 'E2E Unowned Staple',
          aisle: 'dairy',
          kcalPer100: 1,
          proteinPer100: 1,
          carbsPer100: 1,
          fatPer100: 1,
        })
      );

      const aliceRes = await http.get('/api/products').set('Authorization', `Bearer ${alice.accessToken}`).expect(200);
      const aliceProducts: unknown[] = aliceRes.body;
      const parsedAlice = aliceProducts.map(item => ProductResponseSchema.parse(item));
      expect(parsedAlice.map(product => product.name)).toEqual(['Greek Yogurt', 'Sourdough Bread']);
      expect(parsedAlice[0]).toMatchObject({
        id: seededProductIds[0],
        brand: null,
        aisle: 'dairy',
        source: 'personal',
        defaultUnit: 'g',
        gramsPerPiece: null,
        macrosPer100g: { kcal: 59, proteinG: 10, carbsG: 3.6, fatG: 0.4 },
      });
      expect(parsedAlice[1]).toMatchObject({
        brand: 'Oak Farm',
        defaultUnit: 'pcs',
        gramsPerPiece: 45,
        macrosPer100g: { kcal: 265, proteinG: 9, carbsG: 49, fatG: 1.5 },
      });

      const bobRes = await http.get('/api/products').set('Authorization', `Bearer ${bob.accessToken}`).expect(200);
      const bobProducts: unknown[] = bobRes.body;
      expect(bobProducts.map(item => ProductResponseSchema.parse(item).name)).toEqual(["Bob's Oat Drink"]);
    } finally {
      if (seededProductIds.length > 0) {
        await prisma.product.deleteMany({ where: { id: { in: seededProductIds } } });
      }
      await cleanup();
    }
  });

  it('should expose the products endpoint in the OpenAPI doc', async () => {
    const { app, cleanup } = await setup();

    try {
      const doc = buildSwaggerDocument(app);
      expect(doc.paths['/api/products']?.get).toBeDefined();
    } finally {
      await cleanup();
    }
  });
});
