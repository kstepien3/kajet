import { expect, test } from './helpers/e2e-fixtures';
import { RecipesPage } from './helpers/recipes.page';
import { ShellPage } from './helpers/shell.page';

test.describe('Kajet Slice 2B - Cookbook Grid, Tag/Slot Filtering & Kartka z Kajetu', () => {
  test('should browse and filter cookbook, scale Kartka z Kajetu, toggle Simple/Macro Mode, download PDF, and delete recipe', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    const recipes = new RecipesPage(page);
    const shell = new ShellPage(page);

    const shakshuka = await recipes.createRecipeViaApi({
      title: 'Shakshuka with Feta',
      sourceType: 'imported',
      sourceUrl: 'https://www.kwestiasmaku.com/przepis/szakszuka-z-feta',
      sourceAuthor: 'Joanna Nowak',
      sourceAuthorUrl: 'https://www.kwestiasmaku.com/autor/joanna-nowak',
      isPublic: false,
      defaultSlots: ['breakfast'],
      imageUrl: 'http://127.0.0.1:9/broken-shakshuka.jpg',
      tags: ['#vegetarian', '#quick'],
      activeTimeMinutes: 8,
      totalTimeMinutes: 18,
      baseServings: 2,
      equipment: ['pan', 'knife_board'],
      note: 'Simmer gently until whites are set.',
      unitConversions: {
        yieldLabel: '2 portions',
        gramsPerPortion: 340,
        piecesPerPortion: 2,
      },
      perPortionMacrosOverride: {
        kcal: 390,
        proteinG: 22,
        carbsG: 26,
        fatG: 21,
      },
      ingredients: [
        {
          id: 'ing-1',
          customName: 'Plum tomatoes',
          quantity: 400,
          unit: 'g',
          aisle: 'produce',
          optional: false,
          isStaple: false,
        },
        {
          id: 'ing-2',
          customName: 'Olive oil',
          quantity: 10,
          unit: 'ml',
          aisle: 'dry_goods',
          optional: false,
          isStaple: true,
        },
      ],
      steps: [
        {
          id: 'step-1',
          order: 0,
          label: 'Simmer sauce',
          stepText: 'Warm olive oil and simmer tomatoes.',
          timerSeconds: 360,
          isBackground: true,
          ingredientIds: ['ing-1', 'ing-2'],
        },
        {
          id: 'step-2',
          order: 1,
          label: 'Set eggs',
          stepText: 'Crack eggs into the sauce and cover.',
          isBackground: false,
          dependsOnStepId: 'step-1',
          ingredientIds: [],
        },
      ],
    });

    await recipes.createRecipeViaApi({
      title: 'Grandma Apple Pie',
      sourceType: 'original',
      sourceAuthor: 'Grandma Halina',
      isPublic: false,
      defaultSlots: ['snack_other'],
      tags: ['#family', '#dessert'],
      activeTimeMinutes: 15,
      totalTimeMinutes: 60,
      baseServings: 8,
      equipment: ['oven', 'baking_sheet'],
      note: 'Best with tart apples.',
      unitConversions: {},
      ingredients: [
        {
          id: 'ing-pie-1',
          customName: 'Tart apples',
          quantity: 1000,
          unit: 'g',
          aisle: 'produce',
          optional: false,
          isStaple: false,
        },
      ],
      steps: [
        {
          id: 'step-pie-1',
          order: 0,
          label: 'Bake pie',
          stepText: 'Layer dry mix with grated apples and bake.',
          timerSeconds: 2700,
          isBackground: true,
          ingredientIds: ['ing-pie-1'],
        },
      ],
    });

    await recipes.goto();
    await expect(recipes.cards).toHaveCount(2);

    const shakshukaCard = recipes.cardByTitle('Shakshuka with Feta');
    const pieCard = recipes.cardByTitle('Grandma Apple Pie');

    await expect(shakshukaCard).toContainText('Breakfast');
    await expect(shakshukaCard).toContainText('Private');
    await expect(shakshukaCard.getByTestId('recipe-photo-fallback')).toHaveAttribute(
      'src',
      '/images/recipe-placeholder.jpeg'
    );
    await expect(shakshukaCard).not.toContainText('kcal');
    await expect(pieCard.getByTestId('recipe-photo-fallback')).toHaveAttribute(
      'src',
      '/images/recipe-placeholder.jpeg'
    );
    await expect(pieCard).not.toContainText('Private');

    const slotBox = await recipes.slotFilter('all').boundingBox();
    expect(Math.round(slotBox?.height ?? 0)).toBe(40);

    const tagBox = await recipes.tagFilter('#quick').boundingBox();
    expect(tagBox?.height ?? 0).toBeLessThanOrEqual(32);

    await recipes.tagFilter('#quick').click();
    await expect(recipes.cards).toHaveCount(1);
    await expect(shakshukaCard).toBeVisible();
    await recipes.tagFilter('#quick').click();
    await expect(recipes.cards).toHaveCount(2);

    await recipes.slotFilter('breakfast').click();
    await expect(recipes.cards).toHaveCount(1);
    await expect(shakshukaCard).toBeVisible();

    await recipes.tagFilter('#dessert').click();
    await expect(recipes.emptyFiltered).toBeVisible();
    await recipes.clearFiltersButton.click();
    await expect(recipes.cards).toHaveCount(2);

    await recipes.searchInput.fill('apples');
    await expect(recipes.cards).toHaveCount(1);
    await expect(pieCard).toBeVisible();
    await recipes.searchInput.fill('');
    await expect(recipes.cards).toHaveCount(2);

    await shakshukaCard.click();
    await expect(page).toHaveURL(new RegExp(`/recipes/${shakshuka.id}$`));
    await expect(recipes.attributionImported).toBeVisible();
    await expect(recipes.sourceUrlLink).toHaveAttribute(
      'href',
      'https://www.kwestiasmaku.com/przepis/szakszuka-z-feta'
    );
    await expect(recipes.sourceAuthorLink).toHaveAttribute('href', 'https://www.kwestiasmaku.com/autor/joanna-nowak');
    await expect(recipes.attributionImported).toContainText('Joanna Nowak');
    await expect(recipes.equipmentSection).toContainText('Skillet');
    await expect(recipes.equipmentSection).toContainText('Knife & board');
    await expect(recipes.familyNote).toContainText('Simmer gently until whites are set.');
    await expect(recipes.pantryBadge).toHaveCount(0);
    await expect(recipes.stepItems).toHaveCount(2);
    await expect(recipes.macroPill).toBeHidden();

    for (const control of [
      recipes.backButton,
      recipes.pdfButton,
      recipes.editButton,
      recipes.deleteButton,
      recipes.scaleDecreaseButton,
      recipes.scaleIncreaseButton,
      recipes.unitSelect,
    ]) {
      const box = await control.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(40);
    }

    // Parity geometry: the Kartka CTA clears zen-button's 48px lg floor (prototype
    // min-h-[56px]) and the portion steppers are 44px squares (prototype w-11 h-11).
    const ctaBox = await recipes.startCookingButton.boundingBox();
    expect(ctaBox?.height ?? 0).toBeGreaterThanOrEqual(56);
    for (const stepper of [recipes.scaleDecreaseButton, recipes.scaleIncreaseButton]) {
      const stepperBox = await stepper.boundingBox();
      expect(Math.round(stepperBox?.width ?? 0)).toBe(44);
      expect(Math.round(stepperBox?.height ?? 0)).toBe(44);
    }

    await expect(recipes.yieldDisplay).toHaveText('2 por.');
    await expect(recipes.ingredientQuantities().first()).toHaveText('400 g');

    await recipes.scaleIncreaseButton.click();
    await expect(recipes.yieldDisplay).toHaveText('2.5 por.');
    await expect(recipes.ingredientQuantities().first()).toHaveText('500 g');

    await recipes.unitSelect.selectOption('g');
    await expect(recipes.yieldDisplay).toHaveText('850 g');

    await recipes.unitSelect.selectOption('piece');
    await expect(recipes.yieldDisplay).toHaveText('5 pcs');

    await shell.desktopMacroSwitch.click();
    await expect(recipes.macroPill).toBeVisible();
    await expect(recipes.macroPill).toContainText('975 kcal');

    await shell.desktopMacroSwitch.click();
    await expect(recipes.macroPill).toBeHidden();

    await recipes.detailTagChip('#vegetarian').click();
    await expect(page).toHaveURL(/\/recipes$/);
    await expect(recipes.cards).toHaveCount(1);
    await expect(recipes.tagFilter('#family')).toBeVisible();
    await recipes.tagFilter('#vegetarian').click();
    await expect(recipes.cards).toHaveCount(2);

    await shakshukaCard.click();
    await expect(page).toHaveURL(new RegExp(`/recipes/${shakshuka.id}$`));

    const downloadPromise = page.waitForEvent('download');
    await recipes.pdfButton.click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('shakshuka-with-feta.pdf');

    await recipes.deleteButton.click();
    await recipes.deleteConfirmButton.click();
    await expect(page).toHaveURL(/\/recipes$/);
    await expect(recipes.cards).toHaveCount(1);
    await expect(shakshukaCard).toHaveCount(0);

    await page.reload();
    await expect(recipes.cards).toHaveCount(1);
    await expect(pieCard).toBeVisible();
  });

  test('should keep the cookbook header and the card tag row within a 390px viewport', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    const recipes = new RecipesPage(page);
    await page.setViewportSize({ width: 390, height: 844 });

    await recipes.createRecipeViaApi({
      title: 'Mobile Tag Tray',
      sourceType: 'original',
      isPublic: false,
      defaultSlots: ['snack_other'],
      activeTimeMinutes: 5,
      totalTimeMinutes: 10,
      baseServings: 2,
      tags: ['#vegetarian', '#quick', '#family', '#dessert'],
      equipment: ['pan'],
      unitConversions: {},
      ingredients: [
        {
          id: 'ing-1',
          customName: 'Sourdough',
          quantity: 2,
          unit: 'pcs',
          aisle: 'bakery',
          optional: false,
          isStaple: false,
        },
      ],
      steps: [
        {
          id: 'step-1',
          order: 0,
          label: 'Toast',
          stepText: 'Toast the sourdough.',
          isBackground: false,
          ingredientIds: ['ing-1'],
        },
      ],
    });

    await recipes.goto();
    const card = recipes.cardByTitle('Mobile Tag Tray');
    await expect(card).toBeVisible();

    // G6: the stacked header (<48rem) keeps the 48px lg Add-recipe button in-viewport.
    const addBox = await recipes.addRecipeButton.boundingBox();
    expect(addBox?.height ?? 0).toBeGreaterThanOrEqual(48);
    expect((addBox?.x ?? 0) + (addBox?.width ?? 0)).toBeLessThanOrEqual(390);
    const overflowPx = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflowPx).toBeLessThanOrEqual(0);

    // G2: the card footer truncates to two tag chips (prototype slice(0, 2)), one row.
    await expect(card).toContainText('#vegetarian');
    await expect(card).toContainText('#quick');
    await expect(card).not.toContainText('#family');
    await expect(card).not.toContainText('#dessert');
    const [firstChip, secondChip] = await Promise.all([
      card.getByText('#vegetarian').first().boundingBox(),
      card.getByText('#quick').first().boundingBox(),
    ]);
    expect(Math.abs((firstChip?.y ?? 0) - (secondChip?.y ?? 0))).toBeLessThanOrEqual(2);
  });
});
