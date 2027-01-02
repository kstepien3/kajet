import { ShoppingListItemSchema } from '@kajet/shared-contracts';

import {
  createEntry,
  createRecipe,
  getShoppingList,
  makeOatsPayload,
  makeToastPayload,
  parseShoppingList,
  setup,
  type ShoppingE2EContext,
} from './shopping-test-utils';

async function seedTwoDayPlan(context: ShoppingE2EContext, token: string): Promise<void> {
  const { http } = context;
  const oatsId = await createRecipe(http, token, makeOatsPayload());
  const toastId = await createRecipe(http, token, makeToastPayload());
  await createEntry(http, token, { planDate: '2027-01-10', slot: 'breakfast', recipeId: oatsId, cookPortions: 2 });
  await createEntry(http, token, { planDate: '2027-01-11', slot: 'supper', recipeId: toastId });
}

function findItem(body: ReturnType<typeof parseShoppingList>, name: string) {
  const item = body.items.find(candidate => candidate.name === name);
  if (!item) throw new Error(`Expected Shopping List item "${name}"`);
  return item;
}

describe('Shopping List checkmarks, pruning and manual items (E2E)', () => {
  it('should keep checked items checked and update quantities on re-aggregation', async () => {
    const context = await setup();

    try {
      const { http } = context;
      const alice = await context.registerUser('Alice');
      const token = alice.accessToken;
      await seedTwoDayPlan(context, token);

      const firstRes = await getShoppingList(http, token, { anchorDate: '2027-01-10' }).expect(200);
      const firstBody = parseShoppingList(firstRes.body);
      const oats = findItem(firstBody, 'Rolled oats');
      expect(oats.quantity).toBe(100);

      await http
        .patch(`/api/shopping-list/items/${oats.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ checked: true })
        .expect(200);

      const oatsId = await createRecipe(http, token, makeOatsPayload('Second Oats'));
      await createEntry(http, token, {
        planDate: '2027-01-10',
        slot: 'snack_other',
        recipeId: oatsId,
        cookPortions: 2,
      });

      const secondRes = await getShoppingList(http, token, { anchorDate: '2027-01-10' }).expect(200);
      const secondBody = parseShoppingList(secondRes.body);

      const updatedOats = findItem(secondBody, 'Rolled oats');
      expect(updatedOats.id).toBe(oats.id);
      expect(updatedOats.quantity).toBe(200);
      expect(updatedOats.checked).toBe(true);
      expect(secondBody.toBuyCount).toBe(secondBody.items.filter(item => !item.checked).length);
    } finally {
      await context.cleanup();
    }
  });

  it('should prune stale unchecked rows from deselected days but keep checked ones', async () => {
    const context = await setup();

    try {
      const { http, prisma } = context;
      const alice = await context.registerUser('Alice');
      const token = alice.accessToken;
      await seedTwoDayPlan(context, token);

      const bothRes = await getShoppingList(http, token, {
        anchorDate: '2027-01-10',
        dates: '2027-01-10,2027-01-11',
      }).expect(200);
      const bread = findItem(parseShoppingList(bothRes.body), 'Bread');

      await http
        .patch(`/api/shopping-list/items/${bread.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ checked: true })
        .expect(200);

      const narrowedRes = await getShoppingList(http, token, {
        anchorDate: '2027-01-10',
        dates: '2027-01-10',
      }).expect(200);
      const narrowedBody = parseShoppingList(narrowedRes.body);

      expect(narrowedBody.dates).toEqual(['2027-01-10']);
      expect(narrowedBody.plannedMealsCount).toBe(1);
      const keptBread = findItem(narrowedBody, 'Bread');
      expect(keptBread.id).toBe(bread.id);
      expect(keptBread.checked).toBe(true);
      expect(keptBread.sources).toEqual([]);
      expect(narrowedBody.items.map(item => item.name)).not.toContain('Cheese');

      const prunedCount = await prisma.shoppingListItem.count({ where: { name: 'Cheese', checked: false } });
      expect(prunedCount).toBe(0);

      const restoredRes = await getShoppingList(http, token, {
        anchorDate: '2027-01-10',
        dates: '2027-01-10,2027-01-11',
      }).expect(200);
      const cheese = findItem(parseShoppingList(restoredRes.body), 'Cheese');
      expect(cheese.checked).toBe(false);
      expect(findItem(parseShoppingList(restoredRes.body), 'Bread').checked).toBe(true);
    } finally {
      await context.cleanup();
    }
  });

  it('should merge manual items into matching auto items with provenance and delete them independently', async () => {
    const context = await setup();

    try {
      const { http } = context;
      const alice = await context.registerUser('Alice');
      const token = alice.accessToken;
      await seedTwoDayPlan(context, token);

      const manualRes = await http
        .post('/api/shopping-list/items')
        .set('Authorization', `Bearer ${token}`)
        .send({ anchorDate: '2027-01-10', name: 'Bread', quantity: 1, unit: 'pcs', aisle: 'bakery' })
        .expect(201);
      const manualId = ShoppingListItemSchema.parse(manualRes.body).id;

      const mergedRes = await getShoppingList(http, token, { anchorDate: '2027-01-10' }).expect(200);
      const mergedBody = parseShoppingList(mergedRes.body);
      const mergedBread = findItem(mergedBody, 'Bread');

      expect(mergedBody.items.filter(item => item.name === 'Bread')).toHaveLength(1);
      expect(mergedBread.isManual).toBe(false);
      expect(mergedBread.quantity).toBe(3);
      expect(mergedBread.unit).toBe('pcs');
      expect(mergedBread.sources).toEqual([
        {
          kind: 'recipe',
          label: 'Cheese Toast',
          quantity: 2,
          unit: 'pcs',
          planDate: '2027-01-11',
          mealPlanEntryId: expect.any(String),
        },
        { kind: 'manual', label: 'Bread', quantity: 1, unit: 'pcs', shoppingListItemId: manualId },
      ]);
      expect(mergedBody.toBuyCount).toBe(mergedBody.items.length);

      await http
        .post('/api/shopping-list/items')
        .set('Authorization', `Bearer ${token}`)
        .send({ anchorDate: '2027-01-10', name: 'Pickles', quantity: 2, unit: 'pcs' })
        .expect(201);

      const afterPicklesRes = await getShoppingList(http, token, { anchorDate: '2027-01-10' }).expect(200);
      const afterPicklesBody = parseShoppingList(afterPicklesRes.body);
      const picklesItem = findItem(afterPicklesBody, 'Pickles');
      expect(picklesItem.isManual).toBe(true);
      expect(picklesItem.quantity).toBe(2);
      expect(picklesItem.sources).toEqual([
        { kind: 'manual', label: 'Pickles', quantity: 2, unit: 'pcs', shoppingListItemId: picklesItem.id },
      ]);

      await http.delete(`/api/shopping-list/items/${manualId}`).set('Authorization', `Bearer ${token}`).expect(204);

      const afterDeleteRes = await getShoppingList(http, token, { anchorDate: '2027-01-10' }).expect(200);
      const afterDeleteBody = parseShoppingList(afterDeleteRes.body);
      const shrunkBread = findItem(afterDeleteBody, 'Bread');
      expect(shrunkBread.quantity).toBe(2);
      expect(shrunkBread.sources).toHaveLength(1);
      expect(shrunkBread.sources[0].kind).toBe('recipe');
    } finally {
      await context.cleanup();
    }
  });

  it('should group identical manual items into one expandable row and check them together', async () => {
    const context = await setup();

    try {
      const { http, prisma } = context;
      const alice = await context.registerUser('Alice');
      const token = alice.accessToken;

      await http
        .post('/api/shopping-list/items')
        .set('Authorization', `Bearer ${token}`)
        .send({ anchorDate: '2027-01-10', name: 'Test', quantity: 1, unit: 'pcs', aisle: 'other' })
        .expect(201);
      await http
        .post('/api/shopping-list/items')
        .set('Authorization', `Bearer ${token}`)
        .send({ anchorDate: '2027-01-10', name: 'Test', quantity: 2, unit: 'pcs', aisle: 'other' })
        .expect(201);

      const res = await getShoppingList(http, token, { anchorDate: '2027-01-10' }).expect(200);
      const body = parseShoppingList(res.body);

      expect(body.items.filter(item => item.name === 'Test')).toHaveLength(1);
      const grouped = findItem(body, 'Test');
      expect(grouped.isManual).toBe(true);
      expect(grouped.quantity).toBe(3);
      expect(grouped.sources).toHaveLength(2);

      for (const source of grouped.sources) {
        await http
          .patch(`/api/shopping-list/items/${source.shoppingListItemId}`)
          .set('Authorization', `Bearer ${token}`)
          .send({ checked: true })
          .expect(200);
      }
      const uncheckedCount = await prisma.shoppingListItem.count({ where: { name: 'Test', checked: false } });
      expect(uncheckedCount).toBe(0);

      const secondId = grouped.sources[1].shoppingListItemId;
      await http.delete(`/api/shopping-list/items/${secondId}`).set('Authorization', `Bearer ${token}`).expect(204);

      const shrunkBody = parseShoppingList(
        (await getShoppingList(http, token, { anchorDate: '2027-01-10' }).expect(200)).body
      );
      const shrunk = findItem(shrunkBody, 'Test');
      expect(shrunk.quantity).toBe(1);
      expect(shrunk.checked).toBe(true);
      expect(shrunk.sources).toHaveLength(1);
    } finally {
      await context.cleanup();
    }
  });

  it('should merge manual volume contributions into an auto item and normalize the unit', async () => {
    const context = await setup();

    try {
      const { http } = context;
      const alice = await context.registerUser('Alice');
      const token = alice.accessToken;
      await seedTwoDayPlan(context, token);

      await http
        .post('/api/shopping-list/items')
        .set('Authorization', `Bearer ${token}`)
        .send({ anchorDate: '2027-01-10', name: 'Milk', quantity: 2, unit: 'tbsp', aisle: 'dairy' })
        .expect(201);

      const res = await getShoppingList(http, token, { anchorDate: '2027-01-10' }).expect(200);
      const milk = findItem(parseShoppingList(res.body), 'Milk');

      expect(milk.unit).toBe('ml');
      expect(milk.quantity).toBe(230);
      const manualSource = milk.sources.find(source => source.kind === 'manual');
      expect(manualSource).toMatchObject({ quantity: 2, unit: 'tbsp' });
    } finally {
      await context.cleanup();
    }
  });

  it('should reject manual-only edits and deletes on auto-aggregated items', async () => {
    const context = await setup();

    try {
      const { http } = context;
      const alice = await context.registerUser('Alice');
      const token = alice.accessToken;
      await seedTwoDayPlan(context, token);

      const res = await getShoppingList(http, token, { anchorDate: '2027-01-10' }).expect(200);
      const autoItem = findItem(parseShoppingList(res.body), 'Rolled oats');

      const deleteRes = await http
        .delete(`/api/shopping-list/items/${autoItem.id}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(400);
      expect(deleteRes.body.message).toBe('Only manual Shopping List items can be deleted');

      const editRes = await http
        .patch(`/api/shopping-list/items/${autoItem.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Renamed oats' })
        .expect(400);
      expect(editRes.body.message).toBe('Only manual Shopping List items can be edited');

      await http
        .patch(`/api/shopping-list/items/${autoItem.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ checked: false })
        .expect(200);
    } finally {
      await context.cleanup();
    }
  });
});
