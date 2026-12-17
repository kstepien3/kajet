import { CookingModePage, parseDependencyBannerCountdownSeconds } from './helpers/cooking-mode.page';
import { dependencyRecipePayload } from './helpers/cooking-recipes';
import { expect, test } from './helpers/e2e-fixtures';
import { RecipesPage } from './helpers/recipes.page';
import { ShellPage } from './helpers/shell.page';

test.describe('Kajet Slice 3E - Step Dependencies in Cooking Mode (page.clock)', () => {
  test('should enter dependent steps with an idle dependency timer with no dialog — the banner names the dependency step, the quick jump works, and the footer stays fully usable', async ({
    page,
    signedInMember,
  }) => {
    test.setTimeout(60_000);
    void signedInMember;
    await page.clock.install({ time: new Date('2026-12-15T08:00:00') });

    const recipes = new RecipesPage(page);
    const cooking = new CookingModePage(page);
    const recipe = await recipes.createRecipeViaApi(dependencyRecipePayload('Idle Dependency Shakshuka'));

    await recipes.goto();
    await recipes.cardByTitle('Idle Dependency Shakshuka').click();
    await recipes.startCookingButton.click();
    await expect(page).toHaveURL(new RegExp(`/cook/${recipe.id}$`));

    // Step 1 carries no dependency: no banner while its timer sits idle (never started).
    await expect(cooking.dependencyBanner).toHaveCount(0);

    // Forward entry into dependent step-2: the dependency step has no timer entry, so the soft
    // confirmation never fires — Next advances straight away.
    await cooking.nextButton.click();
    await expect(cooking.stepCounter).toHaveText('Step 2 of 4 · Prep toppings');
    await expect(cooking.confirmAcceptButton).toHaveCount(0);
    await expect(cooking.confirmCancelButton).toHaveCount(0);

    // The subtle amber banner names the unfinished dependency step (number + label), without a countdown.
    await expect(cooking.dependencyBanner).toBeVisible();
    await expect(cooking.dependencyBannerText).toHaveText('This step waits on Step 1 (Simmer sauce)');
    await expect(cooking.dependencyJumpButton).toHaveText('Go to Step 1');

    // The quick jump lands on the dependency step; navigation back to the dependent step is free.
    await cooking.dependencyJumpButton.click();
    await expect(cooking.stepCounter).toHaveText('Step 1 of 4 · Simmer sauce');
    await expect(cooking.dependencyBanner).toHaveCount(0);
    await cooking.nextButton.click();
    await expect(cooking.stepCounter).toHaveText('Step 2 of 4 · Prep toppings');
    await expect(cooking.dependencyBanner).toBeVisible();

    // The banner never dims or disables the footer: Previous and Next stay fully enabled, the
    // second dependent step behaves the same, and Finish! arrives fully enabled.
    await expect(cooking.previousButton).toBeEnabled();
    await expect(cooking.nextButton).toBeEnabled();
    await cooking.nextButton.click();
    await expect(cooking.stepCounter).toHaveText('Step 3 of 4 · Combine');
    await expect(cooking.dependencyBannerText).toHaveText('This step waits on Step 1 (Simmer sauce)');
    await expect(cooking.previousButton).toBeEnabled();
    await expect(cooking.nextButton).toBeEnabled();
    await cooking.nextButton.click();
    await expect(cooking.stepCounter).toHaveText('Step 4 of 4 · Serve');
    await expect(cooking.finishButton).toBeVisible();
    await expect(cooking.finishButton).toBeEnabled();
  });

  test('should open the soft confirmation while the dependency timer runs — Wait / stay and Escape each keep the cook on the current step', async ({
    page,
    signedInMember,
  }) => {
    test.setTimeout(60_000);
    void signedInMember;
    await page.clock.install({ time: new Date('2026-12-15T08:00:00') });

    const recipes = new RecipesPage(page);
    const cooking = new CookingModePage(page);
    const recipe = await recipes.createRecipeViaApi(dependencyRecipePayload('Running Dependency Shakshuka'));

    await recipes.goto();
    await recipes.cardByTitle('Running Dependency Shakshuka').click();
    await recipes.startCookingButton.click();
    await expect(page).toHaveURL(new RegExp(`/cook/${recipe.id}$`));

    await cooking.timerToggleButton.click();
    await expect(cooking.timerCountdown).toHaveText('06:00');

    // Forward entry into dependent step-2 with the dependency timer ACTIVELY RUNNING: the soft
    // confirmation names the dependency label and its remaining time, without advancing.
    await cooking.nextButton.click();
    await expect(cooking.confirmDialog).toBeVisible();
    await expect(cooking.confirmAcceptButton).toHaveText('Continue anyway');
    await expect(cooking.confirmCancelButton).toHaveText('Wait / stay');
    await expect(cooking.confirmDialog).toContainText('Step 1 (Simmer sauce)');
    await expect(cooking.confirmDialog).toContainText(/0[56]:\d{2} left/);
    await expect(cooking.stepCounter).toHaveText('Step 1 of 4 · Simmer sauce');

    // Wait / stay keeps the cook on the current step.
    await cooking.confirmCancelButton.click();
    await expect(cooking.confirmDialog).toBeHidden();
    await expect(cooking.stepCounter).toHaveText('Step 1 of 4 · Simmer sauce');

    // The unacknowledged prompt re-fires on the next forward entry; Escape dismisses it the same way.
    await cooking.nextButton.click();
    await expect(cooking.confirmDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(cooking.confirmDialog).toBeHidden();
    await expect(cooking.stepCounter).toHaveText('Step 1 of 4 · Simmer sauce');
    await expect(page).toHaveURL(new RegExp(`/cook/${recipe.id}$`));

    // The dependency timer kept running through both dismissals.
    await expect(cooking.timerPillLabels.first()).toContainText('Simmer sauce');
    await expect(cooking.timerPills.first()).not.toHaveAttribute('data-finished', 'true');
  });

  test('should acknowledge with Continue anyway — the banner keeps ticking, re-entry never re-prompts, and the acknowledgment survives a reload', async ({
    page,
    signedInMember,
  }) => {
    test.setTimeout(90_000);
    void signedInMember;
    await page.clock.install({ time: new Date('2026-12-15T08:00:00') });

    const recipes = new RecipesPage(page);
    const cooking = new CookingModePage(page);
    const recipe = await recipes.createRecipeViaApi(dependencyRecipePayload('Acknowledged Dependency Shakshuka'));

    await recipes.goto();
    await recipes.cardByTitle('Acknowledged Dependency Shakshuka').click();
    await recipes.startCookingButton.click();
    await expect(page).toHaveURL(new RegExp(`/cook/${recipe.id}$`));

    await cooking.timerToggleButton.click();
    await expect(cooking.timerCountdown).toHaveText('06:00');
    await cooking.nextButton.click();
    await expect(cooking.confirmDialog).toBeVisible();
    // "Continue anyway" acknowledges the dependency and advances immediately.
    await cooking.confirmAcceptButton.click();
    await expect(cooking.stepCounter).toHaveText('Step 2 of 4 · Prep toppings');

    // The dependent step carries the banner with the dependency's live countdown.
    await expect(cooking.dependencyBanner).toBeVisible();
    await expect(cooking.dependencyBannerText).toContainText('Step 1 (Simmer sauce)');
    await expect(cooking.dependencyBannerText).toContainText(/— 0[56]:\d{2} left/);

    // The banner countdown ticks live while the dependency timer runs.
    const bannerBefore = ((await cooking.dependencyBannerText.textContent()) ?? '').trim();
    await page.clock.runFor(5_000);
    await expect(cooking.dependencyBannerText).not.toHaveText(bannerBefore);
    const bannerAfter = ((await cooking.dependencyBannerText.textContent()) ?? '').trim();
    const elapsed =
      parseDependencyBannerCountdownSeconds(bannerBefore) - parseDependencyBannerCountdownSeconds(bannerAfter);
    expect(elapsed).toBeGreaterThanOrEqual(4);
    expect(elapsed).toBeLessThanOrEqual(6);

    // Back and forward into the dependent step again in the same session: no second prompt.
    await cooking.previousButton.click();
    await expect(cooking.stepCounter).toHaveText('Step 1 of 4 · Simmer sauce');
    await cooking.nextButton.click();
    await expect(cooking.confirmAcceptButton).toHaveCount(0);
    await expect(cooking.stepCounter).toHaveText('Step 2 of 4 · Prep toppings');

    // The acknowledgment persists with the session: after a reload the still-running dependency
    // timer no longer re-nags the dependent step.
    await page.reload();
    await expect(page).toHaveURL(new RegExp(`/cook/${recipe.id}$`));
    await expect(cooking.stepCounter).toHaveText('Step 2 of 4 · Prep toppings');
    await expect(cooking.timerPills.first()).not.toHaveAttribute('data-finished', 'true');
    await cooking.previousButton.click();
    await expect(cooking.stepCounter).toHaveText('Step 1 of 4 · Simmer sauce');
    await cooking.nextButton.click();
    await expect(cooking.confirmAcceptButton).toHaveCount(0);
    await expect(cooking.stepCounter).toHaveText('Step 2 of 4 · Prep toppings');
    // The banner still names the running dependency after the reload.
    await expect(cooking.dependencyBanner).toBeVisible();
    await expect(cooking.dependencyBannerText).toContainText(/left/);
  });

  test('should advance with no dialog while the dependency timer is paused — the banner stays with its frozen countdown', async ({
    page,
    signedInMember,
  }) => {
    test.setTimeout(60_000);
    void signedInMember;
    await page.clock.install({ time: new Date('2026-12-15T08:00:00') });

    const recipes = new RecipesPage(page);
    const cooking = new CookingModePage(page);
    const recipe = await recipes.createRecipeViaApi(dependencyRecipePayload('Paused Dependency Shakshuka'));

    await recipes.goto();
    await recipes.cardByTitle('Paused Dependency Shakshuka').click();
    await recipes.startCookingButton.click();
    await expect(page).toHaveURL(new RegExp(`/cook/${recipe.id}$`));

    // Run the dependency timer a minute, then pause it: the soft confirmation only fires on RUNNING timers.
    await cooking.timerToggleButton.click();
    await expect(cooking.timerCountdown).toHaveText('06:00');
    await page.clock.runFor(60_000);
    await expect(cooking.timerCountdown).toHaveText(/0[45]:\d{2}/);
    await cooking.timerToggleButton.click(); // pause

    // Forward entry into the dependent step: no dialog while the dependency is paused.
    await cooking.nextButton.click();
    await expect(cooking.stepCounter).toHaveText('Step 2 of 4 · Prep toppings');
    await expect(cooking.confirmAcceptButton).toHaveCount(0);

    // The banner still shows, carrying the paused dependency's frozen countdown.
    await expect(cooking.dependencyBanner).toBeVisible();
    await expect(cooking.dependencyBannerText).toContainText('Step 1 (Simmer sauce)');
    await expect(cooking.dependencyBannerText).toContainText(/— 0[45]:\d{2} left/);

    // The frozen countdown stays frozen while the clock moves on.
    const bannerBefore = ((await cooking.dependencyBannerText.textContent()) ?? '').trim();
    await page.clock.runFor(30_000);
    const bannerAfter = ((await cooking.dependencyBannerText.textContent()) ?? '').trim();
    expect(bannerAfter).toBe(bannerBefore);
  });

  test('should advance with no dialog and no banner once the dependency timer expires and auto-completes its step', async ({
    page,
    signedInMember,
  }) => {
    test.setTimeout(60_000);
    void signedInMember;
    await page.clock.install({ time: new Date('2026-12-15T08:00:00') });

    const recipes = new RecipesPage(page);
    const cooking = new CookingModePage(page);
    const recipe = await recipes.createRecipeViaApi(dependencyRecipePayload('Expired Dependency Shakshuka'));

    await recipes.goto();
    await recipes.cardByTitle('Expired Dependency Shakshuka').click();
    await recipes.startCookingButton.click();
    await expect(page).toHaveURL(new RegExp(`/cook/${recipe.id}$`));

    await cooking.timerToggleButton.click();
    await expect(cooking.timerCountdown).toHaveText('06:00');

    // page.clock fast-forward to expiry: the dependency step auto-completes (toast + done mark).
    await page.clock.fastForward('06:00');
    await page.clock.runFor(100); // flush the render pass the expiry scheduled
    await expect(cooking.toastItems.first()).toContainText('Timer finished: Simmer sauce');
    await expect(cooking.timerPills.first()).toHaveAttribute('data-finished', 'true');
    await cooking.allStepsButton.click();
    await expect(cooking.sheetStep(0)).toHaveAttribute('data-state', 'done');
    await cooking.sheetCloseButton.click();
    await page.clock.runFor(400);
    await expect(cooking.sheet).toBeHidden();

    // Forward entry into the dependent step: the completed dependency releases the banner —
    // no dialog and no banner.
    await cooking.nextButton.click();
    await expect(cooking.stepCounter).toHaveText('Step 2 of 4 · Prep toppings');
    await expect(cooking.confirmAcceptButton).toHaveCount(0);
    await expect(cooking.dependencyBanner).toHaveCount(0);
  });

  test('should survive an accidental close & reopen mid-recipe — dependent steps stay freely navigable to Finish! without any timer', async ({
    page,
    signedInMember,
  }) => {
    test.setTimeout(60_000);
    void signedInMember;
    await page.clock.install({ time: new Date('2026-12-15T08:00:00') });

    const recipes = new RecipesPage(page);
    const cooking = new CookingModePage(page);
    const recipe = await recipes.createRecipeViaApi(dependencyRecipePayload('Reopened Dependency Shakshuka'));

    await recipes.goto();
    await recipes.cardByTitle('Reopened Dependency Shakshuka').click();
    await recipes.startCookingButton.click();
    await expect(page).toHaveURL(new RegExp(`/cook/${recipe.id}$`));

    // Park on the dependent step without starting any timer, then reload (F5): the session
    // resumes on the same step, dependencies still silent and bannered.
    await cooking.nextButton.click();
    await expect(cooking.stepCounter).toHaveText('Step 2 of 4 · Prep toppings');
    await expect(cooking.dependencyBanner).toBeVisible();
    await page.reload();
    await expect(cooking.stepCounter).toHaveText('Step 2 of 4 · Prep toppings');
    await expect(cooking.dependencyBanner).toBeVisible();

    // Browser Back keeps the session alive: the Kartka CTA flips to "Resume cooking" and
    // returning lands on the same dependent step.
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/recipes/${recipe.id}$`));
    await expect(recipes.startCookingButton).toContainText('Resume cooking');
    await recipes.startCookingButton.click();
    await expect(cooking.stepCounter).toHaveText('Step 2 of 4 · Prep toppings');

    // Step freely through both dependent steps to Finish! — no timer was ever started, so no
    // soft confirmation appears anywhere along the way.
    await cooking.nextButton.click();
    await expect(cooking.stepCounter).toHaveText('Step 3 of 4 · Combine');
    await expect(cooking.confirmAcceptButton).toHaveCount(0);
    await expect(cooking.dependencyBanner).toBeVisible();
    await cooking.nextButton.click();
    await expect(cooking.stepCounter).toHaveText('Step 4 of 4 · Serve');
    await expect(cooking.confirmAcceptButton).toHaveCount(0);
    await expect(cooking.dependencyBanner).toHaveCount(0);
    await expect(cooking.finishButton).toBeVisible();
    await cooking.finishButton.click();
    await expect(page).toHaveURL(new RegExp(`/recipes/${recipe.id}$`));
    await expect(recipes.startCookingButton).toContainText('Start cooking');
  });

  test('should honor ArrowRight/ArrowLeft/Escape across free navigation and the soft confirmation, keeping the Parents Test and touch tiers intact', async ({
    page,
    signedInMember,
  }) => {
    test.setTimeout(90_000);
    void signedInMember;
    await page.clock.install({ time: new Date('2026-12-15T08:00:00') });

    const recipes = new RecipesPage(page);
    const cooking = new CookingModePage(page);
    const shell = new ShellPage(page);
    const recipe = await recipes.createRecipeViaApi(dependencyRecipePayload('Keyboard Dependency Shakshuka'));

    await recipes.goto();
    await recipes.cardByTitle('Keyboard Dependency Shakshuka').click();
    // Parents Test: Cooking Mode must stay macro-free even when the member runs Macro Mode.
    await shell.desktopMacroSwitch.click();
    await recipes.startCookingButton.click();
    await expect(page).toHaveURL(new RegExp(`/cook/${recipe.id}$`));
    await expect(page.getByText(/kcal/i)).toHaveCount(0);

    await cooking.timerToggleButton.click();
    await expect(cooking.timerCountdown).toHaveText('06:00');

    // ArrowRight into the dependent step earns the soft confirmation; Escape dismisses it
    // without advancing (and without exiting Cooking Mode).
    await page.keyboard.press('ArrowRight');
    await expect(cooking.confirmDialog).toBeVisible();
    await expect(cooking.confirmAcceptButton).toHaveText('Continue anyway');
    await expect(cooking.confirmCancelButton).toHaveText('Wait / stay');
    await page.keyboard.press('Escape');
    await expect(cooking.confirmDialog).toBeHidden();
    await expect(cooking.stepCounter).toHaveText('Step 1 of 4 · Simmer sauce');

    // ArrowRight again: the dialog actions hold the 48px primary tier; "Continue anyway"
    // acknowledges and advances, leaving the banner on the dependent step.
    await page.keyboard.press('ArrowRight');
    await expect(cooking.confirmDialog).toBeVisible();
    const acceptBox = await cooking.confirmAcceptButton.boundingBox();
    expect(acceptBox?.height ?? 0).toBeGreaterThanOrEqual(48);
    const cancelBox = await cooking.confirmCancelButton.boundingBox();
    expect(cancelBox?.height ?? 0).toBeGreaterThanOrEqual(48);
    await cooking.confirmAcceptButton.click();
    await expect(cooking.stepCounter).toHaveText('Step 2 of 4 · Prep toppings');
    await expect(cooking.dependencyBanner).toBeVisible();

    // ArrowLeft/ArrowRight move freely; the acknowledged dependency never re-prompts.
    await page.keyboard.press('ArrowLeft');
    await expect(cooking.stepCounter).toHaveText('Step 1 of 4 · Simmer sauce');
    await page.keyboard.press('ArrowRight');
    await expect(cooking.confirmAcceptButton).toHaveCount(0);
    await expect(cooking.stepCounter).toHaveText('Step 2 of 4 · Prep toppings');

    // Escape with a running timer opens the discard confirmation and keeps it open until dismissed.
    await page.keyboard.press('Escape');
    await expect(cooking.confirmDialog).toBeVisible();
    await expect(cooking.confirmAcceptButton).toHaveText('Close & discard');
    await page.keyboard.press('Escape');
    await expect(cooking.confirmDialog).toBeHidden();
    await expect(cooking.stepCounter).toHaveText('Step 2 of 4 · Prep toppings');

    // The Close button opens the discard confirmation; cancel keeps the cook on the step.
    await cooking.closeButton.click();
    await expect(cooking.confirmAcceptButton).toHaveText('Close & discard');
    await cooking.confirmCancelButton.click();
    await expect(cooking.confirmDialog).toBeHidden();
    await expect(cooking.stepCounter).toHaveText('Step 2 of 4 · Prep toppings');

    // The second dependent step prompts again (unacknowledged); Escape dismisses it. The footer
    // controls hold the 54px tier throughout.
    await page.keyboard.press('ArrowRight');
    await expect(cooking.confirmDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(cooking.confirmDialog).toBeHidden();
    await expect(cooking.stepCounter).toHaveText('Step 2 of 4 · Prep toppings');
    for (const control of [cooking.nextButton, cooking.previousButton]) {
      const box = await control.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(54);
    }

    // Finish the journey: acknowledge into Step 3, then free-step to Step 4 for an enabled,
    // 54px Finish!.
    await page.keyboard.press('ArrowRight');
    await expect(cooking.confirmDialog).toBeVisible();
    await cooking.confirmAcceptButton.click();
    await expect(cooking.stepCounter).toHaveText('Step 3 of 4 · Combine');
    await page.keyboard.press('ArrowRight');
    await expect(cooking.stepCounter).toHaveText('Step 4 of 4 · Serve');
    await expect(cooking.finishButton).toBeVisible();
    await expect(cooking.finishButton).toBeEnabled();
    const finishBox = await cooking.finishButton.boundingBox();
    expect(finishBox?.height ?? 0).toBeGreaterThanOrEqual(54);

    // No Slice 3C preview surface remains anywhere in the DOM.
    for (const locator of cooking.retiredPreviewLocators) await expect(locator).toHaveCount(0);
  });
});
