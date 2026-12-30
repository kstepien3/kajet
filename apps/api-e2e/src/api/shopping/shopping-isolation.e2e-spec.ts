import { PantryStapleSchema, ShoppingListItemSchema } from '@kajet/shared-contracts';

import { createProduct, getShoppingList, listStaples, parseShoppingList, setup } from './shopping-test-utils';

describe('Shopping List and Pantry Staples isolation (E2E)', () => {
  it('should 404 on cross-Household item and staple access without leaking existence', async () => {
    const context = await setup();

    try {
      const { http, prisma } = context;
      const alice = await context.registerUser('Alice');
      const bob = await context.registerUser('Bob');

      const manualRes = await http
        .post('/api/shopping-list/items')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .send({ anchorDate: '2027-01-10', name: 'Secret Sourdough', quantity: 1, unit: 'pcs' })
        .expect(201);
      const aliceItemId = ShoppingListItemSchema.parse(manualRes.body).id;

      const stapleRes = await http
        .post('/api/pantry-staples')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .send({ name: 'Alice Salt', aisle: 'spices' })
        .expect(201);
      const aliceStapleId = PantryStapleSchema.parse(stapleRes.body).id;

      const aliceProductId = await createProduct(prisma, alice.user.id, 'Alice Paprika');

      const itemPatch = await http
        .patch(`/api/shopping-list/items/${aliceItemId}`)
        .set('Authorization', `Bearer ${bob.accessToken}`)
        .send({ checked: true })
        .expect(404);
      expect(itemPatch.body.message).toBe('Shopping list item not found');
      await http
        .delete(`/api/shopping-list/items/${aliceItemId}`)
        .set('Authorization', `Bearer ${bob.accessToken}`)
        .expect(404);

      const staplePatch = await http
        .patch(`/api/pantry-staples/${aliceStapleId}`)
        .set('Authorization', `Bearer ${bob.accessToken}`)
        .send({ name: 'Hijacked' })
        .expect(404);
      expect(staplePatch.body.message).toBe('Pantry staple not found');
      await http
        .delete(`/api/pantry-staples/${aliceStapleId}`)
        .set('Authorization', `Bearer ${bob.accessToken}`)
        .expect(404);
      await http
        .post(`/api/pantry-staples/${aliceStapleId}/add-to-list`)
        .set('Authorization', `Bearer ${bob.accessToken}`)
        .send({ anchorDate: '2027-01-10' })
        .expect(404);

      const stolenProduct = await http
        .post('/api/pantry-staples')
        .set('Authorization', `Bearer ${bob.accessToken}`)
        .send({ name: 'Sneaky', productId: aliceProductId })
        .expect(404);
      expect(stolenProduct.body.message).toBe('Product not found');

      const bobList = await getShoppingList(http, bob.accessToken, { anchorDate: '2027-01-10' }).expect(200);
      expect(bobList.body).toMatchObject({ plannedMealsCount: 0, toBuyCount: 0, items: [] });
      expect(await listStaples(http, bob.accessToken, '2027-01-10')).toHaveLength(0);

      const aliceAfter = await getShoppingList(http, alice.accessToken, { anchorDate: '2027-01-10' }).expect(200);
      expect(parseShoppingList(aliceAfter.body).items.map(item => item.name)).toContain('Secret Sourdough');
      expect(await listStaples(http, alice.accessToken, '2027-01-10')).toHaveLength(1);
    } finally {
      await context.cleanup();
    }
  });

  it('should 404 on every Shopping and Pantry endpoint when the Member has no active Household', async () => {
    const context = await setup();

    try {
      const { http, prisma } = context;
      const alice = await context.registerUser('Alice');

      await prisma.user.update({ where: { id: alice.user.id }, data: { activeHouseholdId: null } });

      const householdless = await getShoppingList(http, alice.accessToken, { anchorDate: '2027-01-10' }).expect(404);
      expect(householdless.body.message).toBe('Household not found');
      await http
        .post('/api/shopping-list/items')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .send({ anchorDate: '2027-01-10', name: 'Orphan', quantity: 1 })
        .expect(404);
      await http
        .patch('/api/shopping-list/items/00000000-0000-4000-8000-000000000000')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .send({ checked: true })
        .expect(404);
      await http
        .delete('/api/shopping-list/items/00000000-0000-4000-8000-000000000000')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .expect(404);

      const staplesRes = await http
        .get('/api/pantry-staples')
        .query({ anchorDate: '2027-01-10' })
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .expect(404);
      expect(staplesRes.body.message).toBe('Household not found');
      await http
        .post('/api/pantry-staples')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .send({ name: 'Orphan Staple' })
        .expect(404);
      await http
        .post(`/api/pantry-staples/${'00000000-0000-4000-8000-000000000000'}/add-to-list`)
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .send({ anchorDate: '2027-01-10' })
        .expect(404);
    } finally {
      await context.cleanup();
    }
  });

  it('should 401 on unauthenticated Shopping and Pantry requests', async () => {
    const { http, cleanup } = await setup();

    try {
      await getShoppingList(http, 'not-a-token', { anchorDate: '2027-01-10' }).expect(401);
      await http.post('/api/shopping-list/items').send({ anchorDate: '2027-01-10', name: 'Anon' }).expect(401);
      await http.get('/api/pantry-staples').query({ anchorDate: '2027-01-10' }).expect(401);
      await http.post('/api/pantry-staples').send({ name: 'Anon' }).expect(401);
    } finally {
      await cleanup();
    }
  });
});
