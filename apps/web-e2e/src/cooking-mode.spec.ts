import { CookingModePage, parseCountdownSeconds } from './helpers/cooking-mode.page';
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
    await expect(cooking.kcalText).toHaveCount(0);

    // Touch targets: the footer nav is the 54px prototype tier (min-h-[54px]), the timer
    // toggle keeps the 48px primary-action floor, and secondary controls stay >=40px.
    // (The mute toggle and the finished-pill ✕ only mount once a timer exists; the ✕ is
    // checked in the expiry section below.)
    for (const control of [cooking.nextButton, cooking.previousButton]) {
      const box = await control.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(54);
    }
    const timerBox = await cooking.timerToggleButton.boundingBox();
    expect(timerBox?.height ?? 0).toBeGreaterThanOrEqual(48);
    for (const control of [cooking.closeButton, cooking.allStepsButton, cooking.minimizeButton]) {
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

    // --- Background Timer: start on Step 1, ±1 min adjust, ArrowRight, pill keeps ticking ---
    await cooking.timerToggleButton.click();
    await expect(cooking.timerCountdown).toHaveText('06:00');
    await expect(cooking.timerBar).toBeVisible();
    await expect(cooking.timerPillLabels.first()).toHaveText('Simmer sauce: 06:00');
    const muteBox = await cooking.muteButton.boundingBox();
    expect(muteBox?.height ?? 0).toBeGreaterThanOrEqual(40);

    // ±1 min on the running timer: both controls ride the 40px secondary tier, and +1
    // re-anchors the live countdown a minute up (±2s of tick jitter between the reads).
    await expect(cooking.timerPlusButton).toBeVisible();
    await expect(cooking.timerMinusButton).toBeVisible();
    await expect(cooking.timerMinusButton).toBeEnabled();
    const plusBox = await cooking.timerPlusButton.boundingBox();
    expect(plusBox?.height ?? 0).toBeGreaterThanOrEqual(40);
    const countdownBeforeText = ((await cooking.timerCountdown.textContent()) ?? '').trim();
    const countdownBeforePlus = parseCountdownSeconds(countdownBeforeText);
    await cooking.timerPlusButton.click();
    // The re-anchor renders on Angular's next change-detection pass, so a raw readback
    // races it: settle on the retried matcher first. A natural tick only moves the
    // display down, inside the ±2s jitter window the bounds allow.
    await expect(cooking.timerCountdown).not.toHaveText(countdownBeforeText);
    const countdownAfterPlus = parseCountdownSeconds(((await cooking.timerCountdown.textContent()) ?? '').trim());
    expect(countdownAfterPlus - countdownBeforePlus).toBeGreaterThanOrEqual(58);
    expect(countdownAfterPlus - countdownBeforePlus).toBeLessThanOrEqual(60);

    await page.keyboard.press('ArrowRight');
    await expect(cooking.stepCounter).toHaveText('Step 2 of 4: Prep toppings');

    // The pinned pill survives the step change and ticks against its target timestamp
    // (06:00 + the +1 min adjustment above, minus the 5s fast-forward below).
    await expect(cooking.timerBar).toBeVisible();
    await page.clock.runFor(5_000);
    await expect(cooking.timerPillLabels.first()).toHaveText(/Simmer sauce: 06:5\d/);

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
    // Step completion observability lives in the All-steps drawer now (the strip is gone):
    // leaving a plain step marks it done, while the timer step stays un-marked (Next never
    // auto-completes a step carrying `timerSeconds`).
    await cooking.allStepsButton.click();
    await expect(cooking.sheetStep(1)).toHaveClass(/cooking-sheet-step-done/);
    await expect(cooking.sheetStep(0)).not.toHaveClass(/cooking-sheet-step-done/);
    await cooking.sheetCloseButton.click();
    await page.clock.runFor(400);
    await expect(cooking.sheet).toBeHidden();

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
    await expect(cooking.dependencyBanner).toHaveCount(0);
    await expect(cooking.markDoneButton).toHaveCount(0);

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

    // --- Pill tap jumps back to the timer step; −1 min disables near expiry ------------------
    // (A running pill has no ✕ — dismissal is finished-only.)
    await expect(cooking.timerPillDismissButton).toHaveCount(0);
    await cooking.timerPills.first().click();
    await expect(cooking.stepCounter).toHaveText('Step 1 of 4: Simmer sauce');

    // Fast-forward to ≤60s remaining: −1 min disables (it may never push the timer to zero)
    // while +1 stays enabled well below the max(4h, step.timerSeconds) cap.
    await page.clock.fastForward('06:00');
    await expect(cooking.timerMinusButton).toBeDisabled();
    await expect(cooking.timerPlusButton).toBeEnabled();

    // --- page.clock fast-forward: terracotta completion + polite announcement --------------
    await page.clock.fastForward('01:00');
    await page.clock.runFor(100); // flush the render pass the expiry scheduled
    await expect(cooking.toastItems.first()).toContainText('Timer finished: Simmer sauce');
    await expect(
      cooking.politeAnnouncements().filter({ hasText: 'Timer finished: Simmer sauce' }).first()
    ).toBeVisible();
    await expect(cooking.timerPills.first()).toHaveAttribute('data-finished', 'true');
    await expect(cooking.timerPillLabels.first()).toHaveText('Simmer sauce: 00:00');

    // On a finished timer both ±1 min controls unmount (shown only while running/paused),
    // and the finished pill's ✕ keeps the 40px secondary tier.
    await expect(cooking.timerMinusButton).toHaveCount(0);
    await expect(cooking.timerPlusButton).toHaveCount(0);
    const dismissBox = await cooking.timerPillDismissButton.boundingBox();
    expect(dismissBox?.height ?? 0).toBeGreaterThanOrEqual(40);

    // Step 1's expiry completion stays observable in the All-steps drawer (the strip is gone).
    await cooking.allStepsButton.click();
    await expect(cooking.sheetStep(0)).toHaveClass(/cooking-sheet-step-done/);
    await cooking.sheetCloseButton.click();
    await page.clock.runFor(400);
    await expect(cooking.sheet).toBeHidden();

    // The dependency completion releases the gate: walk back to Step 3, Next advances now.
    await page.keyboard.press('ArrowRight');
    await expect(cooking.stepCounter).toHaveText('Step 2 of 4: Prep toppings');
    await page.keyboard.press('ArrowRight');
    await expect(cooking.stepCounter).toHaveText('Step 3 of 4: Combine');
    await cooking.nextButton.click();
    await expect(cooking.stepCounter).toHaveText('Step 4 of 4: Serve');
    await expect(cooking.finishButton).toBeVisible();

    // --- F5 reload recovery (localStorage + history.state) ---------------------------------
    await page.reload();
    await expect(page).toHaveURL(new RegExp(`/cook/${recipe.id}$`));
    await expect(cooking.stepCounter).toHaveText('Step 4 of 4: Serve');
    await expect(cooking.timerBar).toBeVisible();
    await expect(cooking.timerPills.first()).toHaveAttribute('data-finished', 'true');
    // The expiry completion survived the reload: the All-steps drawer still shows Step 1 done.
    await cooking.allStepsButton.click();
    await expect(cooking.sheetStep(0)).toHaveClass(/cooking-sheet-step-done/);
    await cooking.sheetCloseButton.click();
    await page.clock.runFor(400);
    await expect(cooking.sheet).toBeHidden();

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

    // --- Pill tap acknowledges the terracotta highlight; jump-to-step is all it does ---------
    // (The floating "Back to Step X" return affordance was removed in Slice 3D.)
    await cooking.timerPills.first().click();
    await expect(cooking.stepCounter).toHaveText('Step 1 of 4: Simmer sauce');
    await expect(cooking.timerPills.first()).not.toHaveAttribute('data-finished', 'true');

    // Walk back to the final step for Finish! via the normal footer navigation.
    await cooking.nextButton.click();
    await expect(cooking.stepCounter).toHaveText('Step 2 of 4: Prep toppings');
    await cooking.nextButton.click();
    await expect(cooking.stepCounter).toHaveText('Step 3 of 4: Combine');
    await cooking.nextButton.click();
    await expect(cooking.stepCounter).toHaveText('Step 4 of 4: Serve');

    // --- Finish! clears the session and returns to Kartka ----------------------------------
    await cooking.finishButton.click();
    await expect(page).toHaveURL(new RegExp(`/recipes/${recipe.id}$`));
    // The CTA label flips back to the fresh-launch copy: the session is gone.
    await expect(recipes.startCookingButton).toContainText('Start cooking');
  });
});
