import { type CreateRecipeInput } from '@kajet/shared-contracts';

import { CookingModePage, parseTrailingCountdownSeconds } from './helpers/cooking-mode.page';
import { expect, test } from './helpers/e2e-fixtures';
import { RecipesPage } from './helpers/recipes.page';
import { ShellPage } from './helpers/shell.page';

/** The persisted single-session record's storage key (versioned, zod-validated public contract). */
const COOKING_SESSION_STORAGE_KEY = 'kajet_cooking_session';

/** Minimal two-step recipe for the Slice 3D surface tests: a 6-minute background timer + Serve. */
function timerRecipePayload(title: string): CreateRecipeInput {
  return {
    title,
    sourceType: 'original',
    isPublic: false,
    defaultSlots: ['breakfast'],
    activeTimeMinutes: 5,
    totalTimeMinutes: 15,
    baseServings: 2,
    tags: [],
    equipment: [],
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
    ],
    steps: [
      {
        id: 'step-1',
        order: 0,
        label: 'Simmer sauce',
        stepText: 'Simmer the sauce until thick.',
        timerSeconds: 360,
        isBackground: true,
        ingredientIds: ['ing-1'],
      },
      {
        id: 'step-2',
        order: 1,
        label: 'Serve',
        stepText: 'Serve hot with crusty bread.',
        isBackground: false,
        ingredientIds: [],
      },
    ],
  };
}

test.describe('Kajet Slice 3D - Kitchen UX polish surfaces (page.clock)', () => {
  test('should dismiss a finished Background Timer pill in place — no navigation, the completion stays, and the card offers a fresh Start', async ({
    page,
    signedInMember,
  }) => {
    test.setTimeout(60_000);
    void signedInMember;
    await page.clock.install({ time: new Date('2026-12-15T08:00:00') });

    const recipes = new RecipesPage(page);
    const cooking = new CookingModePage(page);
    const recipe = await recipes.createRecipeViaApi(timerRecipePayload('Pill Dismiss Shakshuka'));

    await recipes.goto();
    await recipes.cardByTitle('Pill Dismiss Shakshuka').click();
    await recipes.startCookingButton.click();
    await expect(page).toHaveURL(new RegExp(`/cook/${recipe.id}$`));

    // Start the 6-minute timer on Step 1, then move on: the pill pins itself above every step.
    await cooking.timerToggleButton.click();
    await expect(cooking.timerCountdown).toHaveText('06:00');
    await expect(cooking.timerPillDismissButton).toHaveCount(0); // a running pill has no ✕
    await cooking.nextButton.click();
    await expect(cooking.stepCounter).toHaveText('Step 2 of 2 · Serve');

    // Expire the timer; the finished pill grows its in-place ✕.
    await page.clock.fastForward('06:01');
    await page.clock.runFor(100);
    await expect(cooking.timerPills.first()).toHaveAttribute('data-finished', 'true');
    await expect(cooking.timerPillDismissButton).toBeVisible();

    // The ✕ removes the pill WITHOUT navigating: no jump to the timer's step, no exit.
    await cooking.timerPillDismissButton.click();
    await expect(page).toHaveURL(new RegExp(`/cook/${recipe.id}$`));
    await expect(cooking.stepCounter).toHaveText('Step 2 of 2 · Serve');
    await expect(cooking.timerPills).toHaveCount(0);
    await expect(cooking.timerBar).toBeHidden();

    // The completion mark stays: the All-steps drawer still shows Step 1 done.
    await cooking.allStepsButton.click();
    await expect(cooking.sheetStep(0)).toHaveAttribute('data-state', 'done');
    await cooking.sheetCloseButton.click();
    await page.clock.runFor(400);
    await expect(cooking.sheet).toBeHidden();

    // Back on Step 1, the timer card offers a fresh Start: full countdown, the tappable edit
    // button, and no Reset (that only mounts once a timer has started).
    await cooking.previousButton.click();
    await expect(cooking.stepCounter).toHaveText('Step 1 of 2 · Simmer sauce');
    await expect(cooking.timerCountdown).toHaveText('06:00');
    await expect(cooking.timerToggleButton).toContainText('Start timer');
    await expect(cooking.timerEditButton).toBeVisible();
    await expect(cooking.timerResetButton).toHaveCount(0);
  });

  test('should restart an expired timer from the step duration through the card toggle', async ({
    page,
    signedInMember,
  }) => {
    test.setTimeout(60_000);
    void signedInMember;
    await page.clock.install({ time: new Date('2026-12-15T08:00:00') });

    const recipes = new RecipesPage(page);
    const cooking = new CookingModePage(page);
    const recipe = await recipes.createRecipeViaApi(timerRecipePayload('Restart Shakshuka'));

    await recipes.goto();
    await recipes.cardByTitle('Restart Shakshuka').click();
    await recipes.startCookingButton.click();
    await expect(page).toHaveURL(new RegExp(`/cook/${recipe.id}$`));

    // Run the 6-minute timer to expiry: the toggle flips from Pause to Restart.
    await cooking.timerToggleButton.click();
    await page.clock.fastForward('06:01');
    await page.clock.runFor(100);
    await expect(cooking.timerCountdown).toHaveText('00:00');
    await expect(cooking.timerToggleButton).toContainText('Restart');

    // Restart replays the round from the step duration, running.
    await cooking.timerToggleButton.click();
    await expect(cooking.timerCountdown).toHaveText('06:00');
    await expect(cooking.timerToggleButton).toContainText('Pause');
  });

  test('should amber-accent the Notes button and show the indicator when the recipe carries a family note', async ({
    page,
    signedInMember,
  }) => {
    test.setTimeout(60_000);
    void signedInMember;
    await page.clock.install({ time: new Date('2026-12-15T08:00:00') });

    const recipes = new RecipesPage(page);
    const cooking = new CookingModePage(page);
    const recipe = await recipes.createRecipeViaApi({
      ...timerRecipePayload('Family Note Shakshuka'),
      note: 'Grandma adds cinnamon at the end',
    });

    await recipes.goto();
    await recipes.cardByTitle('Family Note Shakshuka').click();
    await recipes.startCookingButton.click();
    await expect(page).toHaveURL(new RegExp(`/cook/${recipe.id}$`));

    // The header's Notes button flips to the amber accent tier and grows the presence dot.
    await expect(cooking.notesButton).toBeVisible();
    await expect(cooking.notesButton).toHaveAttribute('data-color', 'warning');
    await expect(cooking.notesIndicator).toBeVisible();
  });

  test('should read, edit, and save the family note from the cooking header dialog', async ({
    page,
    signedInMember,
  }) => {
    test.setTimeout(60_000);
    void signedInMember;
    await page.clock.install({ time: new Date('2026-12-15T08:00:00') });

    const recipes = new RecipesPage(page);
    const cooking = new CookingModePage(page);
    const recipe = await recipes.createRecipeViaApi({
      ...timerRecipePayload('Note Edit Shakshuka'),
      note: 'Grandma adds cinnamon at the end',
    });

    await recipes.goto();
    await recipes.cardByTitle('Note Edit Shakshuka').click();
    await recipes.startCookingButton.click();
    await expect(page).toHaveURL(new RegExp(`/cook/${recipe.id}$`));

    // Read mode presents the stored note; Edit prefills the draft in the editor.
    await cooking.notesButton.click();
    await expect(cooking.notesDialog).toBeVisible();
    await expect(cooking.notesDisplay).toContainText('Grandma adds cinnamon at the end');
    await cooking.notesEditButton.click();
    await expect(cooking.notesTextarea).toHaveValue('Grandma adds cinnamon at the end');

    // Saving PATCHes the note, toasts, and closes; the reopened dialog reads the server's answer.
    await cooking.notesTextarea.fill('Two minutes less in the oven');
    await cooking.notesSaveButton.click();
    await expect(cooking.toastItems.first()).toContainText('Note saved');
    await expect(cooking.notesDialog).toHaveCount(0);

    await cooking.notesButton.click();
    await expect(cooking.notesDisplay).toContainText('Two minutes less in the oven');
  });

  test('should minimize into the shell with the session ticking, and return to Cooking Mode through the Active Cooking Banner', async ({
    page,
    signedInMember,
  }) => {
    test.setTimeout(60_000);
    void signedInMember;
    await page.clock.install({ time: new Date('2026-12-15T08:00:00') });

    const recipes = new RecipesPage(page);
    const cooking = new CookingModePage(page);
    const shell = new ShellPage(page);
    const recipe = await recipes.createRecipeViaApi(timerRecipePayload('Minimize Banner Shakshuka'));

    // Launch from the Kartka so in-app history exists: Minimize backs out to the launching page.
    await recipes.goto();
    await recipes.cardByTitle('Minimize Banner Shakshuka').click();
    await recipes.startCookingButton.click();
    await expect(page).toHaveURL(new RegExp(`/cook/${recipe.id}$`));

    // Start the timer, then advance to Step 2 so the banner proves the step index survives.
    await cooking.timerToggleButton.click();
    await expect(cooking.timerCountdown).toHaveText('06:00');
    await cooking.nextButton.click();
    await expect(cooking.stepCounter).toHaveText('Step 2 of 2 · Serve');

    // Minimize: no confirmation dialog; history.back() lands on the recipe's Kartka.
    await cooking.minimizeButton.click();
    await expect(page).toHaveURL(new RegExp(`/recipes/${recipe.id}$`));
    await expect(recipes.startCookingButton).toContainText('Resume cooking');

    // The Active Cooking Banner docks in the shell slot: title, step counter, urgent timer chip.
    // The scoped locator only resolves when the banner really renders inside the dock slot.
    await expect(shell.dockSlot.getByTestId('cooking-banner')).toBeVisible();
    await expect(shell.cookingBannerTitle).toHaveText('Minimize Banner Shakshuka');
    await expect(shell.cookingBannerStep).toHaveText('Step 2 of 2: Serve');
    await expect(shell.cookingBannerTimer).toContainText('Simmer sauce');

    // The session keeps ticking while docked: the chip countdown follows the running timer.
    const chipBefore = parseTrailingCountdownSeconds((await shell.cookingBannerTimer.textContent()) ?? '');
    await page.clock.runFor(5_000);
    const chipAfter = parseTrailingCountdownSeconds((await shell.cookingBannerTimer.textContent()) ?? '');
    expect(chipBefore - chipAfter).toBeGreaterThanOrEqual(4);
    expect(chipBefore - chipAfter).toBeLessThanOrEqual(6);

    // Tapping the banner returns to /cook/:id with the session intact.
    await shell.cookingBannerLink.click();
    await expect(page).toHaveURL(new RegExp(`/cook/${recipe.id}$`));
    await expect(cooking.stepCounter).toHaveText('Step 2 of 2 · Serve');
    await expect(cooking.timerPillLabels.first()).toHaveText(/Simmer sauce: 0[3-5]:\d{2}/);
    await expect(cooking.timerPills.first()).not.toHaveAttribute('data-finished', 'true');
  });

  test('should discard the session from the banner ✕ — cancel keeps it, confirm clears the banner and the Kartka CTA', async ({
    page,
    signedInMember,
  }) => {
    test.setTimeout(60_000);
    void signedInMember;
    await page.clock.install({ time: new Date('2026-12-15T08:00:00') });

    const recipes = new RecipesPage(page);
    const cooking = new CookingModePage(page);
    const shell = new ShellPage(page);
    const recipe = await recipes.createRecipeViaApi(timerRecipePayload('Banner Discard Shakshuka'));

    await recipes.goto();
    await recipes.cardByTitle('Banner Discard Shakshuka').click();
    await recipes.startCookingButton.click();
    await expect(page).toHaveURL(new RegExp(`/cook/${recipe.id}$`));
    await cooking.timerToggleButton.click();
    await expect(cooking.timerCountdown).toHaveText('06:00');

    // Minimize to the Kartka: the banner docks there with the session alive.
    await cooking.minimizeButton.click();
    await expect(page).toHaveURL(new RegExp(`/recipes/${recipe.id}$`));
    await expect(shell.cookingBanner).toBeVisible();

    // The ✕ is a clean circular 40px target, separated from the tap link by a subtle divider.
    const dismissBox = await shell.cookingBannerDismiss.boundingBox();
    expect(dismissBox?.height ?? 0).toBeGreaterThanOrEqual(40);
    expect(dismissBox?.width ?? 0).toBeGreaterThanOrEqual(40);
    await expect(shell.cookingBannerDivider).toBeVisible();

    // The ✕ opens the discard confirmation (and never triggers the banner's navigation);
    // cancel keeps the banner and the session.
    await shell.cookingBannerDismiss.click();
    await expect(page).toHaveURL(new RegExp(`/recipes/${recipe.id}$`));
    await expect(cooking.confirmAcceptButton).toBeVisible();
    await expect(cooking.confirmAcceptButton).toHaveText('Close & discard');
    await cooking.confirmCancelButton.click();
    await page.clock.runFor(400);
    await expect(cooking.confirmAcceptButton).toBeHidden();
    await expect(shell.cookingBanner).toBeVisible();
    await expect(recipes.startCookingButton).toContainText('Resume cooking');

    // Confirm clears the session: the banner is gone and the Kartka CTA offers a fresh start.
    await shell.cookingBannerDismiss.click();
    await expect(cooking.confirmAcceptButton).toBeVisible();
    await cooking.confirmAcceptButton.click();
    await page.clock.runFor(400);
    await expect(cooking.confirmAcceptButton).toBeHidden();
    await expect(shell.cookingBanner).toBeHidden();
    await expect(recipes.startCookingButton).toContainText('Start cooking');
  });

  test('should hydrate the persisted session on a shell route — the banner ticks a running timer, and an overdue one finishes after reload', async ({
    page,
    signedInMember,
  }) => {
    test.setTimeout(60_000);
    void signedInMember;
    await page.clock.install({ time: new Date('2026-12-15T08:00:00') });

    const recipes = new RecipesPage(page);
    const cooking = new CookingModePage(page);
    const shell = new ShellPage(page);
    const recipe = await recipes.createRecipeViaApi(timerRecipePayload('Hydration Shakshuka'));

    await recipes.goto();
    await recipes.cardByTitle('Hydration Shakshuka').click();
    await recipes.startCookingButton.click();
    await expect(page).toHaveURL(new RegExp(`/cook/${recipe.id}$`));
    await cooking.timerToggleButton.click();
    await expect(cooking.timerCountdown).toHaveText('06:00');

    // Minimize to the Kartka, then reload the shell route: bootstrap hydration must restore
    // the session and the banner reappears carrying the running timer's chip.
    await cooking.minimizeButton.click();
    await expect(page).toHaveURL(new RegExp(`/recipes/${recipe.id}$`));
    await page.reload();
    await expect(shell.cookingBanner).toBeVisible();
    await expect(shell.cookingBannerTitle).toHaveText('Hydration Shakshuka');
    await expect(shell.cookingBannerStep).toHaveText('Step 1 of 2: Simmer sauce');
    const runningChip = parseTrailingCountdownSeconds((await shell.cookingBannerTimer.textContent()) ?? '');
    expect(runningChip).toBeGreaterThan(0);
    expect(runningChip).toBeLessThanOrEqual(360);

    // Simulate "the tab was closed while the timer ran": push the persisted target into the
    // past, then reload again. Boot hydration must finish the overdue timer silently — the
    // audio is not observable, so the finished chip state and the toast are the proof.
    await page.evaluate(key => {
      const raw = window.localStorage.getItem(key);
      if (!raw) throw new Error('Missing the persisted cooking session');
      const session: { timers: Record<string, { isRunning: boolean; targetEndTimestampMs: number | null }> } =
        JSON.parse(raw);
      for (const timer of Object.values(session.timers)) {
        if (timer.isRunning && timer.targetEndTimestampMs !== null) {
          timer.targetEndTimestampMs -= 10 * 60 * 1000;
        }
      }
      window.localStorage.setItem(key, JSON.stringify(session));
    }, COOKING_SESSION_STORAGE_KEY);
    await page.reload();

    await expect(cooking.toastItems.first()).toContainText('Timer finished: Simmer sauce');
    await expect(shell.cookingBanner).toBeVisible();
    await expect(shell.cookingBannerTimer).toContainText('Simmer sauce · 00:00');
  });
});
