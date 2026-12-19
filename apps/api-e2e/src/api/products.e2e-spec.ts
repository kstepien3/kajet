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

describe('Products personal CRUD seam (E2E)', () => {
  it('should enforce 401 when unauthenticated on all /api/products endpoints', async () => {
    const { http, cleanup } = await setup();

    try {
      await http.get('/api/products').expect(401);
      await http
        .post('/api/products')
        .send({ name: 'Protein Bar', macrosPer100g: { kcal: 1, proteinG: 1, carbsG: 1, fatG: 1 } })
        .expect(401);
      await http.delete('/api/products/550e8400-e29b-41d4-a716-446655440030').expect(401);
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

  it('should filter the owner-scoped list by a case-insensitive name search without crossing owners', async () => {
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
          aisle: 'bakery',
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
        })
      );

      const search = async (term: string, token: string): Promise<string[]> => {
        const res = await http
          .get(`/api/products?search=${encodeURIComponent(term)}`)
          .set('Authorization', `Bearer ${token}`)
          .expect(200);
        const body: unknown[] = res.body;
        return body.map(item => ProductResponseSchema.parse(item).name);
      };

      expect(await search('greek', alice.accessToken)).toEqual(['Greek Yogurt']);
      expect(await search('YOGUR', alice.accessToken)).toEqual(['Greek Yogurt']);
      expect(await search('oat', alice.accessToken)).toEqual([]);
      expect(await search('bread', alice.accessToken)).toEqual(['Sourdough Bread']);
      expect(await search('', alice.accessToken)).toEqual(['Greek Yogurt', 'Sourdough Bread']);
      expect(await search('zzz', alice.accessToken)).toEqual([]);
    } finally {
      if (seededProductIds.length > 0) {
        await prisma.product.deleteMany({ where: { id: { in: seededProductIds } } });
      }
      await cleanup();
    }
  });

  it('should create personal products pinned to the caller with defaults and per-100g macro mapping', async () => {
    const { http, registerUser, prisma, cleanup } = await setup();

    try {
      const alice = await registerUser('Alice');

      const minimal = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .send({ name: 'Protein Bar', macrosPer100g: { kcal: 350, proteinG: 30, carbsG: 36, fatG: 10 } })
        .expect(201);
      const parsedMinimal = ProductResponseSchema.parse(minimal.body);
      expect(parsedMinimal).toMatchObject({
        name: 'Protein Bar',
        brand: null,
        aisle: 'other',
        source: 'personal',
        defaultUnit: 'g',
        gramsPerPiece: null,
        macrosPer100g: { kcal: 350, proteinG: 30, carbsG: 36, fatG: 10 },
      });

      const full = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .send({
          name: '  Drożdżówka  ',
          brand: 'Oak Farm',
          aisle: 'bakery',
          defaultUnit: 'pcs',
          gramsPerPiece: 100,
          macrosPer100g: { kcal: 350, proteinG: 6, carbsG: 45, fatG: 12 },
        })
        .expect(201);
      const parsedFull = ProductResponseSchema.parse(full.body);
      expect(parsedFull).toMatchObject({
        name: 'Drożdżówka',
        brand: 'Oak Farm',
        aisle: 'bakery',
        defaultUnit: 'pcs',
        gramsPerPiece: 100,
        macrosPer100g: { kcal: 350, proteinG: 6, carbsG: 45, fatG: 12 },
      });

      const stored = await prisma.product.findUniqueOrThrow({ where: { id: parsedMinimal.id } });
      expect(stored.source).toBe('personal');
      expect(stored.ownerUserId).toBe(alice.user.id);
      expect(stored.kcalPer100).toBe(350);
      expect(stored.proteinPer100).toBe(30);

      const list = await http.get('/api/products').set('Authorization', `Bearer ${alice.accessToken}`).expect(200);
      const body: unknown[] = list.body;
      expect(body.map(item => ProductResponseSchema.parse(item).name)).toEqual(['Drożdżówka', 'Protein Bar']);
    } finally {
      await cleanup();
    }
  });

  it('should ignore source and ownership fields in the payload, pinning source personal and the caller as owner', async () => {
    const { http, registerUser, prisma, cleanup } = await setup();

    try {
      const alice = await registerUser('Alice');
      const bob = await registerUser('Bob');

      const res = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .send({
          name: 'Smuggled Row',
          source: 'household',
          ownerUserId: bob.user.id,
          macrosPer100g: { kcal: 100, proteinG: 5, carbsG: 10, fatG: 3 },
        })
        .expect(201);
      const parsed = ProductResponseSchema.parse(res.body);
      expect(parsed.source).toBe('personal');

      const stored = await prisma.product.findUniqueOrThrow({ where: { id: parsed.id } });
      expect(stored.source).toBe('personal');
      expect(stored.ownerUserId).toBe(alice.user.id);
      expect(stored.householdId).toBeNull();

      const bobList = await http.get('/api/products').set('Authorization', `Bearer ${bob.accessToken}`).expect(200);
      const bobBody: unknown[] = bobList.body;
      expect(bobBody).toEqual([]);
    } finally {
      await cleanup();
    }
  });

  it('should reject invalid personal product payloads', async () => {
    const { http, registerUser, prisma, cleanup } = await setup();

    try {
      const alice = await registerUser('Alice');
      const macros = { kcal: 100, proteinG: 5, carbsG: 10, fatG: 3 };

      await http
        .post('/api/products')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .send({ name: '   ', macrosPer100g: macros })
        .expect(400);
      await http
        .post('/api/products')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .send({ name: 'Bar', macrosPer100g: { ...macros, kcal: -1 } })
        .expect(400);
      await http
        .post('/api/products')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .send({ name: 'Bar', aisle: 'frozen-foods', macrosPer100g: macros })
        .expect(400);
      await http
        .post('/api/products')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .send({ name: 'Bar', gramsPerPiece: 0, macrosPer100g: macros })
        .expect(400);
      await http
        .post('/api/products')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .send({ macrosPer100g: macros })
        .expect(400);

      const storedCount = await prisma.product.count({ where: { ownerUserId: alice.user.id } });
      expect(storedCount).toBe(0);
    } finally {
      await cleanup();
    }
  });

  it('should delete only the callers own products and 404 otherwise without leaking existence', async () => {
    const { http, registerUser, prisma, cleanup } = await setup();
    const seededProductIds: string[] = [];

    try {
      const alice = await registerUser('Alice');
      const bob = await registerUser('Bob');

      const created = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .send({ name: 'Greek Yogurt', macrosPer100g: { kcal: 59, proteinG: 10, carbsG: 3.6, fatG: 0.4 } })
        .expect(201);
      const aliceProductId = ProductResponseSchema.parse(created.body).id;

      const unownedId = await seedProduct(prisma, {
        ownerUserId: null,
        name: 'E2E Unowned Staple',
        aisle: 'dairy',
        kcalPer100: 1,
        proteinPer100: 1,
        carbsPer100: 1,
        fatPer100: 1,
      });
      seededProductIds.push(unownedId);

      await http.delete('/api/products/not-a-uuid').set('Authorization', `Bearer ${alice.accessToken}`).expect(400);

      // Bob cannot touch Alice's product or the unowned catalog-style row.
      await http
        .delete(`/api/products/${aliceProductId}`)
        .set('Authorization', `Bearer ${bob.accessToken}`)
        .expect(404);
      await http.delete(`/api/products/${unownedId}`).set('Authorization', `Bearer ${bob.accessToken}`).expect(404);

      const stillThere = await prisma.product.findUnique({ where: { id: aliceProductId } });
      expect(stillThere).not.toBeNull();

      await http
        .delete(`/api/products/${aliceProductId}`)
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .expect(204);
      await http
        .delete(`/api/products/${aliceProductId}`)
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .expect(404);

      const list = await http.get('/api/products').set('Authorization', `Bearer ${alice.accessToken}`).expect(200);
      expect(list.body).toEqual([]);
    } finally {
      if (seededProductIds.length > 0) {
        await prisma.product.deleteMany({ where: { id: { in: seededProductIds } } });
      }
      await cleanup();
    }
  });

  it('should expose the products endpoints in the OpenAPI doc', async () => {
    const { app, cleanup } = await setup();

    try {
      const doc = buildSwaggerDocument(app);
      expect(doc.paths['/api/products']?.get).toBeDefined();
      expect(doc.paths['/api/products']?.post).toBeDefined();
      expect(doc.paths['/api/products/{id}']?.delete).toBeDefined();
    } finally {
      await cleanup();
    }
  });
});
