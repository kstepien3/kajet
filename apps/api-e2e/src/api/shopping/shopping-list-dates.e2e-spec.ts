import {
  createEntry,
  createRecipe,
  getShoppingList,
  makeLegacyEntry,
  makeOatsPayload,
  makeToastPayload,
  parseShoppingList,
  setup,
} from './shopping-test-utils';

describe('Shopping List rolling dates and legacy entries (E2E)', () => {
  it('should aggregate a rolling window spanning two ISO weeks via comma-separated and repeated dates params', async () => {
    const { http, registerUser, cleanup } = await setup();

    try {
      const alice = await registerUser('Alice');
      const token = alice.accessToken;

      const oatsId = await createRecipe(http, token, makeOatsPayload());
      const toastId = await createRecipe(http, token, makeToastPayload());
      await createEntry(http, token, { planDate: '2027-01-10', slot: 'breakfast', recipeId: oatsId, cookPortions: 2 });
      await createEntry(http, token, { planDate: '2027-01-11', slot: 'supper', recipeId: toastId });

      const commaRes = await getShoppingList(http, token, {
        anchorDate: '2027-01-10',
        dates: '2027-01-10,2027-01-11',
      }).expect(200);
      const commaBody = parseShoppingList(commaRes.body);

      expect(commaBody.anchorDate).toBe('2027-01-10');
      expect(commaBody.dates).toEqual(['2027-01-10', '2027-01-11']);
      expect(commaBody.plannedMealsCount).toBe(2);
      expect(commaBody.dayMealCounts).toEqual({ '2027-01-10': 1, '2027-01-11': 1 });
      expect(commaBody.items.map(item => [item.name, item.quantity, item.unit])).toEqual([
        ['Cheese', 60, 'g'],
        ['Milk', 200, 'ml'],
        ['Bread', 2, 'pcs'],
        ['Rolled oats', 100, 'g'],
      ]);
      expect(commaBody.items.every(item => !item.checked && item.aggregationKey !== null)).toBe(true);

      const repeatedRes = await getShoppingList(
        http,
        token,
        'anchorDate=2027-01-10&dates=2027-01-10&dates=2027-01-11'
      ).expect(200);
      expect(repeatedRes.body).toEqual(commaRes.body);

      const unorderedRes = await getShoppingList(http, token, {
        anchorDate: '2027-01-10',
        dates: '2027-01-11,2027-01-10,2027-01-10',
      }).expect(200);
      expect(parseShoppingList(unorderedRes.body).dates).toEqual(['2027-01-10', '2027-01-11']);
    } finally {
      await cleanup();
    }
  });

  it('should default to the 7-day window starting at anchorDate across the ISO week boundary', async () => {
    const { http, registerUser, cleanup } = await setup();

    try {
      const alice = await registerUser('Alice');
      const token = alice.accessToken;

      const oatsId = await createRecipe(http, token, makeOatsPayload());
      const toastId = await createRecipe(http, token, makeToastPayload());
      await createEntry(http, token, { planDate: '2027-01-10', slot: 'breakfast', recipeId: oatsId, cookPortions: 2 });
      await createEntry(http, token, { planDate: '2027-01-11', slot: 'supper', recipeId: toastId });

      const res = await getShoppingList(http, token, { anchorDate: '2027-01-07' }).expect(200);
      const body = parseShoppingList(res.body);

      expect(body.dates).toEqual([
        '2027-01-07',
        '2027-01-08',
        '2027-01-09',
        '2027-01-10',
        '2027-01-11',
        '2027-01-12',
        '2027-01-13',
      ]);
      expect(body.dayMealCounts).toEqual({
        '2027-01-07': 0,
        '2027-01-08': 0,
        '2027-01-09': 0,
        '2027-01-10': 1,
        '2027-01-11': 1,
        '2027-01-12': 0,
        '2027-01-13': 0,
      });
      expect(body.plannedMealsCount).toBe(2);
      expect(body.toBuyCount).toBe(body.items.length);

      await getShoppingList(http, token, { anchorDate: '07-01-2027' }).expect(400);
    } finally {
      await cleanup();
    }
  });

  it('should aggregate legacy householdId-null entries for Household Members but never for non-members', async () => {
    const { http, prisma, registerUser, cleanup } = await setup();

    try {
      const alice = await registerUser('Alice');
      const bob = await registerUser('Bob');

      const oatsId = await createRecipe(http, alice.accessToken, makeOatsPayload());
      const aliceEntry = await createEntry(http, alice.accessToken, {
        planDate: '2027-01-10',
        slot: 'breakfast',
        recipeId: oatsId,
        cookPortions: 2,
      });
      await makeLegacyEntry(prisma, aliceEntry);

      const bobOatsId = await createRecipe(http, bob.accessToken, makeOatsPayload('Bob Oats'));
      const bobEntry = await createEntry(http, bob.accessToken, {
        planDate: '2027-01-10',
        slot: 'breakfast',
        recipeId: bobOatsId,
        cookPortions: 2,
      });
      await makeLegacyEntry(prisma, bobEntry);

      const res = await getShoppingList(http, alice.accessToken, {
        anchorDate: '2027-01-10',
        dates: '2027-01-10',
      }).expect(200);
      const body = parseShoppingList(res.body);

      expect(body.plannedMealsCount).toBe(1);
      expect(body.dayMealCounts).toEqual({ '2027-01-10': 1 });
      expect(body.items.map(item => [item.name, item.quantity])).toEqual([
        ['Milk', 200],
        ['Rolled oats', 100],
      ]);
      expect(body.items[0].memberIds).toEqual([alice.user.id]);
      expect(body.items.every(item => item.householdId === alice.user.activeHouseholdId)).toBe(true);
    } finally {
      await cleanup();
    }
  });
});
