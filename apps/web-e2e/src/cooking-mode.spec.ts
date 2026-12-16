import { CookingModePage } from './helpers/cooking-mode.page';
import { expect, test } from './helpers/e2e-fixtures';
import { RecipesPage } from './helpers/recipes.page';
import { ShellPage } from './helpers/shell.page';

test.describe('Kajet Slice 3C - Cooking Mode full kitchen journey (page.clock)', () => {
  test('should launch from Kartka, gate dependent steps behind a read-only preview, expire a background timer, recover across reload & Back, and finish', async ({
    page,
    signedInMember,
  }) => {
    test.setTimeout(90_000);
    void signedInMember;

    // Install the clock before any page script runs so countdowns derive from a known Date.
    // The clock keeps running (real-time sync), so the app's render pipeline stays alive;
    // runFor/fastForward below fire due timers on demand without freezing rendering.
    await page.clock.install({ time: new Date('2026-12-15T08:00:00') });

    const recipes = new RecipesPage(page);
    const cooking = new CookingModePage(page);
    const shell = new ShellPage(page);

    const recipe = await recipes.createRecipeViaApi({
      title: 'Sunday Shakshuka',
      sourceType: 'original',
      isPublic: false,
      defaultSlots: ['breakfast'],
      activeTimeMinutes: 5,
      totalTimeMinutes: 15,
      baseServings: 2,
      tags: ['#vegetarian'],
      equipment: ['pan'],
      unitConversions: {},
      ingredients: [
        {
          id: 'ing-1',
          customName: 'Chopped tomatoes',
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
        {
          id: 'ing-3',
          customName: 'Eggs',
          quantity: 4,
          unit: 'pcs',
          aisle: 'dairy',
          optional: false,
          isStaple: false,
        },
      ],
      steps: [
        {
          id: 'step-1',
          order: 0,
          label: 'Simmer sauce',
          stepText: 'Warm @{ing:ing-2|10} olive oil and simmer @{ing:ing-1|400} chopped tomatoes.',
          timerSeconds: 360,
          isBackground: true,
          ingredientIds: ['ing-1', 'ing-2'],
        },
        {
          id: 'step-2',
          order: 1,
          label: 'Prep toppings',
          stepText: 'Slice the fresh herbs.',
          isBackground: false,
          ingredientIds: [],
        },
        {
          id: 'step-3',
          order: 2,
          label: 'Combine',
          stepText: 'Crack @{ing:ing-3|4} eggs into the pan and cover.',
          isBackground: false,
          dependsOnStepId: 'step-1',
          ingredientIds: ['ing-3'],
        },
        {
          id: 'step-4',
          order: 3,
          label: 'Serve',
          stepText: 'Serve hot with crusty bread.',
          isBackground: false,
          ingredientIds: [],
        },
      ],
    });

    // --- Kartka z Kajetu launch -----------------------------------------------------------
    await recipes.goto();
    const kartka = recipes.cardByTitle('Sunday Shakshuka');
    await kartka.click();
    await expect(page).toHaveURL(new RegExp(`/recipes/${recipe.id}$`));

    // Cooking Mode must stay macro-free even when the member runs Macro Mode.
    await shell.desktopMacroSwitch.click();

    await recipes.scaleIncreaseButton.click();
    await expect(recipes.yieldDisplay).toHaveText('2.5 por.');

    await recipes.startCookingButton.click();
    // Clean top-level URL: no query params carried over from the launch state.
    await expect(page).toHaveURL(new RegExp(`/cook/${recipe.id}$`));
    // Distraction-free: no shell sidebar or bottom navigation chrome.
    await expect(shell.sidebar).toBeHidden();
    await expect(shell.mobileBottomNav).toBeHidden();

    // --- Step-scoped ingredients, @-mention scaling, Parents Test sizing -------------------
    await expect(cooking.stepCounter).toHaveText('Step 1 of 4: Simmer sauce');
    await expect(cooking.stepIngredientsPanel).toBeVisible();
    await expect(cooking.stepIngredientRows).toHaveCount(2);
    await expect(cooking.stepIngredientQuantities.first()).toHaveText('500 g');
    await expect(cooking.stepIngredientQuantities.nth(1)).toHaveText('12.5 ml');
    // Inline @-mentions render scaled: step-1 text mentions olive oil first, then tomatoes.
    await expect(cooking.stepMentions.first()).toContainText('12.5 ml');
    await expect(cooking.stepMentions.nth(1)).toContainText('500 g');
    await expect(cooking.stepText).not.toContainText('@{ing:');
    // Cooking Mode stays 100% free of calorie overlays in Simple and Macro Mode alike
    // (the member is in Macro Mode here).
    await expect(page.getByText(/kcal/i)).toHaveCount(0);

    // Touch targets: the footer nav is the 54px prototype tier (min-h-[54px]), the timer
    // toggle keeps the 48px primary-action floor, and secondary controls stay >=40px.
    // (The mute toggle only mounts once a timer exists; it's checked after the start below.)
    for (const control of [cooking.nextButton, cooking.previousButton]) {
      const box = await control.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(54);
    }
    const timerBox = await cooking.timerToggleButton.boundingBox();
    expect(timerBox?.height ?? 0).toBeGreaterThanOrEqual(48);
    for (const control of [cooking.closeButton, cooking.allStepsButton, cooking.stripStep(0)]) {
      const box = await control.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(40);
    }

    // G4 fill: Previous carries a solid --background wash against the white footer bar
    // (prototype bg-[#FAF8F4]) and softens to 0.4 opacity while disabled (disabled:opacity-40).
    const previousStyle = await cooking.previousButton.evaluate(el => {
      const probe = document.createElement('span');
      probe.style.backgroundColor = 'var(--background)';
      document.body.append(probe);
      const expected = getComputedStyle(probe).backgroundColor;
      probe.remove();
      const styles = getComputedStyle(el);
      return { backgroundColor: styles.backgroundColor, expected, opacity: styles.opacity };
    });
    expect(previousStyle.opacity).toBe('0.4');
    expect(previousStyle.backgroundColor).toBe(previousStyle.expected);

    // --- Background Timer: start on Step 1, advance with ArrowRight, pill keeps ticking ----
    await cooking.timerToggleButton.click();
    await expect(cooking.timerCountdown).toHaveText('06:00');
    await expect(cooking.timerBar).toBeVisible();
    await expect(cooking.timerPillLabels.first()).toHaveText('Simmer sauce: 06:00');
    const muteBox = await cooking.muteButton.boundingBox();
    expect(muteBox?.height ?? 0).toBeGreaterThanOrEqual(40);

    await page.keyboard.press('ArrowRight');
    await expect(cooking.stepCounter).toHaveText('Step 2 of 4: Prep toppings');

    // The pinned pill survives the step change and ticks against its target timestamp.
    await expect(cooking.timerBar).toBeVisible();
    await page.clock.runFor(5_000);
    await expect(cooking.timerPillLabels.first()).toHaveText(/Simmer sauce: 05:5\d/);

    // --- "All steps" read-only preview sheet without leaving Step 2 ------------------------
    await cooking.allStepsButton.click();
    await expect(cooking.sheet).toBeVisible();
    await expect(cooking.sheetSteps).toHaveCount(4);
    await expect(cooking.sheetStep(0)).toContainText('Simmer sauce');
    await expect(cooking.sheetStep(0)).toContainText('6 min timer');
    await expect(cooking.sheetStep(2)).toContainText('Combine');

    await cooking.sheetCloseButton.click();
    await page.clock.runFor(400);
    await expect(cooking.sheet).toBeHidden();
    await expect(cooking.stepCounter).toHaveText('Step 2 of 4: Prep toppings');

    // --- Advance to the dependent Step 3 ---------------------------------------------------
    await cooking.nextButton.click();
    await expect(cooking.stepCounter).toHaveText('Step 3 of 4: Combine');
    await expect(cooking.stripStep(1)).toHaveAttribute('aria-label', 'Step 2, completed');

    // --- Dependency-gated Next: read-only preview instead of advancing ---------------------
    await cooking.nextButton.click();
    await expect(cooking.stepCounter).toHaveText('Step 3 of 4: Combine');
    await expect(cooking.previewBadge).toHaveText('Preview — waiting for Step 1');
    await expect(cooking.previewLiveRegion).toContainText('Preview — waiting for Step 1');
    await expect(cooking.stepText).toHaveText('Serve hot with crusty bread.');
    await expect(cooking.backToLatestButton).toHaveText('Go back to latest step');
    await expect(cooking.nextButton).toHaveCount(0);
    await expect(cooking.previousButton).toHaveCount(0);
    // No StepDependencyBanner and no manual override ship with the preview gate.
    await expect(page.getByTestId('cooking-dependency-banner')).toHaveCount(0);
    await expect(page.getByTestId('cooking-mark-done-button')).toHaveCount(0);

    // ArrowRight is a no-op while previewing; "Go back to latest step" closes and restores the row.
    await page.keyboard.press('ArrowRight');
    await expect(cooking.previewBadge).toBeVisible();
    await cooking.backToLatestButton.click();
    await expect(cooking.previewBadge).toHaveCount(0);
    await expect(cooking.nextButton).toBeVisible();
    await expect(cooking.previousButton).toBeVisible();

    // Next re-previews while the dependency is still incomplete; ArrowLeft closes it too.
    await cooking.nextButton.click();
    await expect(cooking.previewBadge).toBeVisible();
    await page.keyboard.press('ArrowLeft');
    await expect(cooking.previewBadge).toHaveCount(0);

    // Escape closes the preview instead of exiting Cooking Mode.
    await cooking.nextButton.click();
    await expect(cooking.previewBadge).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(cooking.previewBadge).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`/cook/${recipe.id}$`));

    // --- Close guard while the background timer still runs ----------------------------------
    await cooking.closeButton.click();
    await expect(cooking.confirmAcceptButton).toBeVisible();
    await cooking.confirmCancelButton.click();
    await page.clock.runFor(400);
    await expect(cooking.confirmAcceptButton).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`/cook/${recipe.id}$`));

    // --- page.clock fast-forward: terracotta completion + polite announcement --------------
    await page.clock.fastForward('06:01');
    await page.clock.runFor(100); // flush the render pass the expiry scheduled
    await expect(cooking.toastItems.first()).toContainText('Timer finished: Simmer sauce');
    await expect(
      cooking.politeAnnouncements().filter({ hasText: 'Timer finished: Simmer sauce' }).first()
    ).toBeVisible();
    await expect(cooking.timerPills.first()).toHaveAttribute('data-finished', 'true');
    await expect(cooking.timerPillLabels.first()).toHaveText('Simmer sauce: 00:00');
    await expect(cooking.stripStep(0)).toHaveAttribute('aria-label', 'Step 1, completed');

    // The dependency completion releases the gate: Next advances normally now.
    await cooking.nextButton.click();
    await expect(cooking.stepCounter).toHaveText('Step 4 of 4: Serve');
    await expect(cooking.finishButton).toBeVisible();

    // --- F5 reload recovery (localStorage + history.state) ---------------------------------
    await page.reload();
    await expect(page).toHaveURL(new RegExp(`/cook/${recipe.id}$`));
    await expect(cooking.stepCounter).toHaveText('Step 4 of 4: Serve');
    await expect(cooking.timerBar).toBeVisible();
    await expect(cooking.timerPills.first()).toHaveAttribute('data-finished', 'true');
    await expect(cooking.stripStep(0)).toHaveAttribute('aria-label', 'Step 1, completed');

    // --- Browser Back keeps the session alive: the Kartka CTA flips to "Resume cooking" -----
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/recipes/${recipe.id}$`));
    await expect(recipes.startCookingButton).toContainText('Resume cooking');

    await recipes.startCookingButton.click();
    await expect(page).toHaveURL(new RegExp(`/cook/${recipe.id}$`));
    await expect(cooking.stepCounter).toHaveText('Step 4 of 4: Serve');

    // --- Close guard while an unacknowledged finished timer is active ----------------------
    await cooking.closeButton.click();
    await expect(cooking.confirmAcceptButton).toBeVisible();
    await cooking.confirmCancelButton.click();
    await page.clock.runFor(400);
    await expect(cooking.confirmCancelButton).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`/cook/${recipe.id}$`));

    // --- Pill tap acknowledges the terracotta highlight and jumps with Back to Step X ------
    await cooking.timerPills.first().click();
    await expect(cooking.stepCounter).toHaveText('Step 1 of 4: Simmer sauce');
    await expect(cooking.timerPills.first()).not.toHaveAttribute('data-finished', 'true');
    await expect(cooking.backToStepButton).toHaveText('Back to Step 4');
    await cooking.backToStepButton.click();
    await expect(cooking.stepCounter).toHaveText('Step 4 of 4: Serve');

    // --- Finish! clears the session and returns to Kartka ----------------------------------
    await cooking.finishButton.click();
    await expect(page).toHaveURL(new RegExp(`/recipes/${recipe.id}$`));
    // The CTA label flips back to the fresh-launch copy: the session is gone.
    await expect(recipes.startCookingButton).toContainText('Start cooking');
  });
});
