import { CookingModePage } from './helpers/cooking-mode.page';
import { timerRecipePayload } from './helpers/cooking-recipes';
import { expect, test } from './helpers/e2e-fixtures';
import { RecipesPage } from './helpers/recipes.page';
import { ShellPage } from './helpers/shell.page';

/** A viewport rectangle; `boundingBox()` yields null for detached or hidden elements. */
interface ViewportBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Whether two viewport bounding boxes intersect; a missing box (null) never intersects. */
function boxesIntersect(a: ViewportBox | null, b: ViewportBox | null): boolean {
  if (a === null || b === null) return false;
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

test.describe('Kajet toast placement - never over the dock (page.clock)', () => {
  test('should keep the expiry toast clear of the dock banner on desktop and on mobile', async ({
    page,
    signedInMember,
  }) => {
    test.setTimeout(60_000);
    void signedInMember;
    await page.clock.install({ time: new Date('2026-12-15T08:00:00') });

    const recipes = new RecipesPage(page);
    const cooking = new CookingModePage(page);
    const shell = new ShellPage(page);
    const recipe = await recipes.createRecipeViaApi(timerRecipePayload('Toast Overlap Shakshuka'));

    await recipes.goto();
    await recipes.cardByTitle('Toast Overlap Shakshuka').click();
    await recipes.startCookingButton.click();
    await expect(page).toHaveURL(new RegExp(`/cook/${recipe.id}$`));
    await cooking.timerToggleButton.click();
    await expect(cooking.timerCountdown).toHaveText('06:00');

    // Minimize to the docked banner, then run the timer to expiry while docked: the completion
    // toast fires over the shell while the banner still owns the viewport's bottom strip.
    await cooking.minimizeButton.click();
    await expect(shell.cookingBanner).toBeVisible();
    await page.clock.fastForward('06:00');
    await page.clock.runFor(100); // flush the render pass the expiry scheduled
    await expect(cooking.toastItems.first()).toContainText('Timer finished');

    // Desktop: the toast stack sits in the clearance band ABOVE the dock — its box never
    // intersects the dock slot or the banner's box.
    const toastBox = await cooking.toastItems.first().boundingBox();
    const dockBox = await shell.dockSlot.boundingBox();
    const bannerBox = await shell.cookingBanner.boundingBox();
    expect(boxesIntersect(toastBox, dockBox)).toBe(false);
    expect(boxesIntersect(toastBox, bannerBox)).toBe(false);

    // Mobile: the toast moves to the viewport top, so the no-overlap holds structurally.
    await page.setViewportSize({ width: 375, height: 667 });
    await expect(cooking.toastItems.first()).toBeVisible();
    const mobileToastBox = await cooking.toastItems.first().boundingBox();
    const mobileDockBox = await shell.dockSlot.boundingBox();
    const mobileBannerBox = await shell.cookingBanner.boundingBox();
    expect(boxesIntersect(mobileToastBox, mobileDockBox)).toBe(false);
    expect(boxesIntersect(mobileToastBox, mobileBannerBox)).toBe(false);
  });
});
