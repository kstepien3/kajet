import { expect, test } from './helpers/e2e-fixtures';
import { RecipeEditorPage } from './helpers/recipe-editor.page';
import { RecipesPage } from './helpers/recipes.page';
import { ShellPage } from './helpers/shell.page';

test.describe('Kajet Slice 2C - Full Recipe Editor (Create / Edit & Private Imported Lock)', () => {
  test('should create an original recipe manually, view in Cookbook & Kartka, edit with Macro Mode, and persist across reload', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    const shell = new ShellPage(page);
    const recipes = new RecipesPage(page);
    const editor = new RecipeEditorPage(page);

    await recipes.goto();
    await shell.addRecipeCta.click();
    await expect(shell.addRecipeDialog).toBeVisible();
    await expect(shell.addRecipeTab('link')).toBeDisabled();
    await expect(shell.addRecipeTab('pdf')).toBeDisabled();
    await expect(shell.addRecipeTab('photo')).toBeDisabled();

    await shell.addRecipeTab('manual').click();
    await expect(page).toHaveURL(/\/recipes\/new$/);
    await expect(editor.pageHeading).toHaveText('New Recipe');
    await expect(editor.macrosSection).toBeHidden();

    for (const control of [
      editor.titleInput,
      editor.originOriginalButton,
      editor.originImportedButton,
      editor.addIngredientButton,
      editor.addStepButton,
      editor.submitButton,
    ]) {
      const box = await control.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(40);
    }

    await editor.activeTimeInput.fill('30');
    await editor.totalTimeInput.fill('10');
    await editor.submitButton.click();
    await expect(editor.validationText('This field is required').first()).toBeVisible();
    await expect(editor.validationText('Total time cannot be less than active time')).toBeVisible();

    await editor.titleInput.fill('Grandma Tomato Soup');
    await editor.activeTimeInput.fill('15');
    await editor.totalTimeInput.fill('45');
    await editor.baseServingsInput.fill('4');
    await editor.noteInput.fill('Serve with fresh basil.');

    await editor.openConversions();
    await editor.yieldLabelInput.fill('4 bowls');
    await editor.gramsPerPortionInput.fill('350');

    await editor.slotButton('breakfast').click();
    await editor.slotButton('lunch_dinner').click();
    await expect(editor.slotButton('breakfast')).toHaveAttribute('aria-pressed', 'true');
    await expect(editor.slotButton('lunch_dinner')).toHaveAttribute('aria-pressed', 'true');
    await editor.equipmentButton('pot').click();
    await editor.equipmentButton('blender').click();

    await editor.suggestedTagButton('#family').click();
    await editor.tagInput.fill('comfort');
    await editor.tagAddButton.click();
    await expect(editor.tagChip('#comfort')).toBeVisible();
    const selectedTagBox = await editor.tagChip('#comfort').boundingBox();
    const suggestedTagBox = await editor.suggestedTagButton('#quick').boundingBox();
    expect(selectedTagBox?.height ?? 0).toBeLessThanOrEqual(32);
    expect(suggestedTagBox?.height ?? 0).toBeLessThanOrEqual(32);

    await editor.sourceAuthorInput.fill('Grandma Halina');

    await editor.pasteToggleButton.click();
    await editor.pasteTextarea.fill('800 g Plum tomatoes\n500 ml Vegetable stock');
    await editor.pasteApplyButton.click();
    await expect(editor.ingredientNameInput(0)).toHaveValue('Plum tomatoes');
    await expect(editor.ingredientNameInput(1)).toHaveValue('Vegetable stock');
    await expect(editor.ingredientPantrySwitch(0)).toHaveCount(0);
    await expect(editor.ingredientPantrySwitch(1)).toHaveCount(0);

    await editor.stepLabelInput(0).fill('Simmer tomatoes');
    await editor.stepTimerInput(0).fill('00:10:00');
    const stepIngChipBox = await editor.stepIngredientChips(0).first().boundingBox();
    expect(stepIngChipBox?.height ?? 0).toBeLessThanOrEqual(32);

    await editor.stepDescriptionInput(0).click();
    await editor.stepDescriptionInput(0).pressSequentially('Simmer ');
    await editor.stepIngredientChips(0).filter({ hasText: 'Plum tomatoes' }).click();
    await editor.stepMentionTokens(0).first().click();
    await expect(editor.stepMentionPopover).toBeVisible();
    await editor.stepMentionQtyInput.fill('400');

    await editor.stepDescriptionInput(0).click();
    await editor.stepDescriptionInput(0).press('End');
    await editor.stepDescriptionInput(0).pressSequentially(' with @Veg');
    await expect(editor.stepMentionAutocomplete).toBeVisible();
    await editor.stepMentionAutocomplete.getByRole('option', { name: /Vegetable stock/ }).click();

    await editor.addStepButton.click();
    await editor.stepLabelInput(1).fill('Blend smooth');
    await editor.stepDependencySelect(1).selectOption({ index: 1 });
    await editor.stepDescriptionInput(1).fill('Blend until smooth and serve hot.');

    await editor.submitButton.click();
    await expect(page).toHaveURL(/\/recipes\/[0-9a-f-]{36}$/);
    const createdUrl = page.url();

    await expect(recipes.mealSlotBadges).toHaveCount(2);
    await expect(recipes.attributionOriginal).toContainText('Grandma Halina');
    await expect(recipes.equipmentSection).toContainText('Pot');
    await expect(recipes.equipmentSection).toContainText('Blender');
    await expect(recipes.familyNote).toContainText('Serve with fresh basil.');
    await expect(recipes.stepItems).toHaveCount(2);
    const firstStepMentions = recipes.stepMentions(0);
    await expect(firstStepMentions).toHaveText(['400 g Plum tomatoes', 'Vegetable stock']);
    await expect(recipes.stepItems.nth(0)).not.toContainText('@');

    await recipes.scaleIncreaseButton.click();
    await expect(firstStepMentions).toHaveText(['450 g Plum tomatoes', 'Vegetable stock']);
    await recipes.scaleDecreaseButton.click();

    await shell.navigateDesktopTo('recipes');
    await expect(recipes.cardByTitle('Grandma Tomato Soup')).toBeVisible();
    await recipes.cardByTitle('Grandma Tomato Soup').click();
    await expect(page).toHaveURL(createdUrl);

    await recipes.editButton.click();
    await expect(page).toHaveURL(new RegExp(`${createdUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/edit$`));
    await expect(editor.titleInput).toHaveValue('Grandma Tomato Soup');
    await expect(editor.stepTimerInput(0)).toHaveValue('00:10:00');

    await shell.desktopMacroSwitch.click();
    await expect(editor.macrosSection).toBeVisible();
    await editor.macroKcalInput.fill('240');
    await editor.macroProteinInput.fill('7');
    await editor.macroCarbsInput.fill('32');
    await editor.macroFatInput.fill('9');
    await editor.titleInput.fill('Grandma Roasted Tomato Soup');
    await editor.submitButton.click();

    await expect(page).toHaveURL(createdUrl);
    await expect(editor.pageHeading).toHaveText('Grandma Roasted Tomato Soup');
    await expect(recipes.macroPill).toContainText('960 kcal');

    await page.reload();
    await expect(editor.pageHeading).toHaveText('Grandma Roasted Tomato Soup');
    await expect(recipes.macroPill).toContainText('960 kcal');
  });

  test('should create an imported recipe with permanent private lock and URL validation', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    const recipes = new RecipesPage(page);
    const editor = new RecipeEditorPage(page);

    await editor.gotoNew();
    await editor.originImportedButton.click();
    await expect(editor.importedPrivacyLock).toBeVisible();

    await editor.titleInput.fill('Imported Pesto Pasta');
    await editor.sourceAuthorInput.fill('Joanna Nowak');
    await editor.sourceAuthorUrlInput.fill('https://www.kwestiasmaku.com/joanna-nowak');
    await editor.sourceUrlInput.fill('invalid-url');
    await editor.ingredientNameInput(0).fill('Fusilli pasta');
    await editor.ingredientQtyInput(0).fill('250');
    await editor.stepDescriptionInput(0).fill('Boil pasta al dente and toss with pesto.');

    await editor.submitButton.click();
    await expect(editor.validationText('Enter a valid URL')).toBeVisible();

    await editor.sourceUrlInput.fill('https://www.kwestiasmaku.com/przepis/makaron-z-pesto');
    await editor.submitButton.click();

    await expect(page).toHaveURL(/\/recipes\/[0-9a-f-]{36}$/);
    await expect(recipes.attributionImported).toBeVisible();
    await expect(recipes.attributionImported).toContainText('Joanna Nowak');
    await expect(recipes.sourceUrlLink).toHaveAttribute('href', 'https://www.kwestiasmaku.com/przepis/makaron-z-pesto');

    await recipes.goto();
    const card = recipes.cardByTitle('Imported Pesto Pasta');
    await expect(card).toBeVisible();
    await expect(card).toContainText('Private');
  });

  test('should block saving when a step timer is only partially typed instead of silently dropping it', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    const editor = new RecipeEditorPage(page);

    await editor.gotoNew();
    await editor.titleInput.fill('Partial Timer Dish');
    await editor.ingredientNameInput(0).fill('Water');
    await editor.ingredientQtyInput(0).fill('500');
    await editor.stepDescriptionInput(0).fill('Boil the water.');

    // Minutes-only entry leaves the native time input in its bad-input state:
    // the value sanitises to '' and Chromium emits no input events, so the
    // editor must flag and block instead of dropping the timer on save.
    const timer = editor.stepTimerInput(0);
    await timer.click();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('0');
    await page.keyboard.press('5');

    await editor.submitButton.click();

    await expect(editor.stepTimerBadInputHint(0)).toBeVisible();
    await expect(page.getByTestId('editor-steps-error')).toContainText('Complete or clear the timer of step 1');
    await expect(page).toHaveURL(/\/recipes\/new$/);
  });
});
