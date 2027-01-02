import { makeCreateRecipePayload, PantryStapleSchema } from '@kajet/shared-contracts';

import {
  createEntry,
  createRecipe,
  getShoppingList,
  listStaples,
  parseShoppingList,
  setup,
} from './shopping-test-utils';

function makeOliveOilRecipePayload(title = 'Garlic Shrimp'): ReturnType<typeof makeCreateRecipePayload> {
  return makeCreateRecipePayload({
    title,
    baseServings: 2,
    ingredients: [
      {
        id: 'ing-oil',
        customName: 'Olive oil',
        quantity: 2,
        unit: 'tbsp',
        aisle: 'spices',
        isStaple: true,
      },
      {
        id: 'ing-shrimp',
        customName: 'Shrimp',
        quantity: 300,
        unit: 'g',
        aisle: 'meat_fish',
        isStaple: false,
      },
    ],
    steps: [
      {
        id: 'step-1',
        order: 0,
        label: 'Sauté',
        stepText: 'Sauté the shrimp in olive oil.',
        ingredientIds: ['ing-oil', 'ing-shrimp'],
      },
    ],
  });
}

describe('Pantry Staples auto-seed, re-add and low-flag transitions (E2E)', () => {
  it('should auto-seed isStaple ingredients on recipe write without overwriting user edits', async () => {
    const context = await setup();

    try {
      const { http } = context;
      const alice = await context.registerUser('Alice');
      const token = alice.accessToken;

      const recipeId = await createRecipe(http, token, makeOliveOilRecipePayload());

      const seeded = await listStaples(http, token, '2027-01-10');
      expect(seeded).toHaveLength(1);
      expect(seeded[0]).toMatchObject({
        name: 'Olive oil',
        aisle: 'spices',
        defaultQuantity: 1,
        defaultUnit: 'pcs',
        isLow: false,
        isOnList: false,
        onListQuantity: null,
        onListUnit: null,
        lastBoughtAt: null,
      });

      await http
        .patch(`/api/pantry-staples/${seeded[0].id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ defaultQuantity: 2, defaultUnit: 'ml' })
        .expect(200);

      await http
        .patch(`/api/recipes/${recipeId}`)
        .set('Authorization', `Bearer ${token}`)
        .send(makeOliveOilRecipePayload('Garlic Shrimp v2'))
        .expect(200);

      const afterUpdate = await listStaples(http, token, '2027-01-10');
      expect(afterUpdate).toHaveLength(1);
      expect(afterUpdate[0].id).toBe(seeded[0].id);
      expect(afterUpdate[0]).toMatchObject({ name: 'Olive oil', defaultQuantity: 2, defaultUnit: 'ml' });

      await http.get('/api/pantry-staples').set('Authorization', `Bearer ${token}`).expect(400);
    } finally {
      await context.cleanup();
    }
  });

  it('should never resurrect a user-deleted staple on Shopping List reads', async () => {
    const context = await setup();

    try {
      const { http } = context;
      const alice = await context.registerUser('Alice');
      const token = alice.accessToken;

      const recipeId = await createRecipe(http, token, makeOliveOilRecipePayload());
      const seeded = await listStaples(http, token, '2027-01-10');
      expect(seeded).toHaveLength(1);

      await createEntry(http, token, { planDate: '2027-01-10', slot: 'supper', recipeId, cookPortions: 2 });

      await http.delete(`/api/pantry-staples/${seeded[0].id}`).set('Authorization', `Bearer ${token}`).expect(204);

      const listAfterDelete = await listStaples(http, token, '2027-01-10');
      expect(listAfterDelete).toHaveLength(0);

      const shoppingRes = await getShoppingList(http, token, { anchorDate: '2027-01-10' }).expect(200);
      const shopping = parseShoppingList(shoppingRes.body);
      expect(shopping.items.map(item => item.name)).toContain('Olive oil');

      expect(await listStaples(http, token, '2027-01-10')).toHaveLength(0);

      await http
        .patch(`/api/recipes/${recipeId}`)
        .set('Authorization', `Bearer ${token}`)
        .send(makeOliveOilRecipePayload('Garlic Shrimp v3'))
        .expect(200);
      expect(await listStaples(http, token, '2027-01-10')).toHaveLength(1);

      const reshoppingRes = await getShoppingList(http, token, { anchorDate: '2027-01-10' }).expect(200);
      const reshopping = parseShoppingList(reshoppingRes.body);
      expect(reshopping.items.map(item => item.name)).not.toContain('Olive oil');
      expect(reshopping.items.map(item => item.name)).toContain('Shrimp');
    } finally {
      await context.cleanup();
    }
  });

  it('should insert then increment the anchored Shopping List row on repeated add-to-list taps', async () => {
    const context = await setup();

    try {
      const { http } = context;
      const alice = await context.registerUser('Alice');
      const token = alice.accessToken;

      const stapleRes = await http
        .post('/api/pantry-staples')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Salt', aisle: 'spices', defaultQuantity: 1, defaultUnit: 'pcs' })
        .expect(201);
      const staple = PantryStapleSchema.parse(stapleRes.body);

      const firstAdd = await http
        .post(`/api/pantry-staples/${staple.id}/add-to-list`)
        .set('Authorization', `Bearer ${token}`)
        .send({ anchorDate: '2027-01-10' })
        .expect(200);
      expect(firstAdd.body).toMatchObject({ isLow: true, isOnList: true, onListQuantity: 1, onListUnit: 'pcs' });

      const listRes = await getShoppingList(http, token, { anchorDate: '2027-01-10' }).expect(200);
      const salt = parseShoppingList(listRes.body).items.find(item => item.name === 'Salt');
      expect(salt).toMatchObject({ isManual: true, quantity: 1, unit: 'pcs', pantryStapleId: staple.id });
      expect(salt?.sources).toEqual([
        expect.objectContaining({ kind: 'pantry', label: 'Salt', shoppingListItemId: salt?.id }),
      ]);

      const secondAdd = await http
        .post(`/api/pantry-staples/${staple.id}/add-to-list`)
        .set('Authorization', `Bearer ${token}`)
        .send({ anchorDate: '2027-01-10' })
        .expect(200);
      expect(secondAdd.body).toMatchObject({ isOnList: true, onListQuantity: 2, onListUnit: 'pcs' });

      const secondListRes = await getShoppingList(http, token, { anchorDate: '2027-01-10' }).expect(200);
      const saltRows = parseShoppingList(secondListRes.body).items.filter(item => item.name === 'Salt');
      expect(saltRows).toHaveLength(1);
      expect(saltRows[0].quantity).toBe(2);

      const otherAnchor = await listStaples(http, token, '2027-01-17');
      expect(otherAnchor[0]).toMatchObject({ isOnList: false, onListQuantity: null, onListUnit: null });

      await http
        .post(`/api/pantry-staples/${staple.id}/add-to-list`)
        .set('Authorization', `Bearer ${token}`)
        .send({})
        .expect(400);
    } finally {
      await context.cleanup();
    }
  });

  it('should increment a matching manual fallback row and skip checked rows', async () => {
    const context = await setup();

    try {
      const { http } = context;
      const alice = await context.registerUser('Alice');
      const token = alice.accessToken;

      await http
        .post('/api/shopping-list/items')
        .set('Authorization', `Bearer ${token}`)
        .send({ anchorDate: '2027-01-10', name: 'Butter', quantity: 1, unit: 'g', aisle: 'dairy' })
        .expect(201);

      const stapleRes = await http
        .post('/api/pantry-staples')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Butter', aisle: 'dairy', defaultQuantity: 500, defaultUnit: 'g' })
        .expect(201);
      const staple = PantryStapleSchema.parse(stapleRes.body);

      await http
        .post(`/api/pantry-staples/${staple.id}/add-to-list`)
        .set('Authorization', `Bearer ${token}`)
        .send({ anchorDate: '2027-01-10' })
        .expect(200);

      const mergedRes = await getShoppingList(http, token, { anchorDate: '2027-01-10' }).expect(200);
      const butterRows = parseShoppingList(mergedRes.body).items.filter(item => item.name === 'Butter');
      expect(butterRows).toHaveLength(1);
      expect(butterRows[0].quantity).toBe(501);
      expect(butterRows[0].pantryStapleId).toBe(staple.id);

      const butterId = butterRows[0].id;
      await http
        .patch(`/api/shopping-list/items/${butterId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ checked: true })
        .expect(200);

      await http
        .post(`/api/pantry-staples/${staple.id}/add-to-list`)
        .set('Authorization', `Bearer ${token}`)
        .send({ anchorDate: '2027-01-10' })
        .expect(200);

      const freshRes = await getShoppingList(http, token, { anchorDate: '2027-01-10' }).expect(200);
      const afterChecked = parseShoppingList(freshRes.body).items.filter(item => item.name === 'Butter');
      expect(afterChecked).toHaveLength(2);
      expect(afterChecked.find(item => item.checked)?.quantity).toBe(501);
      expect(afterChecked.find(item => !item.checked)?.quantity).toBe(500);
    } finally {
      await context.cleanup();
    }
  });

  it('should record lastBoughtAt and clear isLow on check, and restore isLow on uncheck', async () => {
    const context = await setup();

    try {
      const { http } = context;
      const alice = await context.registerUser('Alice');
      const token = alice.accessToken;

      const stapleRes = await http
        .post('/api/pantry-staples')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Flour', aisle: 'dry_goods', defaultQuantity: 1, defaultUnit: 'g' })
        .expect(201);
      const staple = PantryStapleSchema.parse(stapleRes.body);

      await http
        .post(`/api/pantry-staples/${staple.id}/add-to-list`)
        .set('Authorization', `Bearer ${token}`)
        .send({ anchorDate: '2027-01-10' })
        .expect(200);

      const listRes = await getShoppingList(http, token, { anchorDate: '2027-01-10' }).expect(200);
      const flour = parseShoppingList(listRes.body).items.find(item => item.name === 'Flour');
      expect(flour).toBeDefined();

      await http
        .patch(`/api/shopping-list/items/${flour?.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ checked: true })
        .expect(200);

      const checkedStaples = await listStaples(http, token, '2027-01-10');
      const checkedFlour = checkedStaples.find(stapleRow => stapleRow.id === staple.id);
      expect(checkedFlour).toMatchObject({ isLow: false });
      expect(checkedFlour?.lastBoughtAt).not.toBeNull();
      expect(new Date(checkedFlour?.lastBoughtAt ?? '').getTime()).toBeGreaterThan(Date.now() - 60_000);

      await http
        .patch(`/api/shopping-list/items/${flour?.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ checked: false })
        .expect(200);

      const uncheckedStaples = await listStaples(http, token, '2027-01-10');
      const uncheckedFlour = uncheckedStaples.find(stapleRow => stapleRow.id === staple.id);
      expect(uncheckedFlour).toMatchObject({ isLow: true, lastBoughtAt: checkedFlour?.lastBoughtAt });
    } finally {
      await context.cleanup();
    }
  });
});
