import { TestBed } from '@angular/core/testing';
import { ZenToastService } from '@ui/toast';
import { vi } from 'vitest';

import { NavigationHistoryService } from '@/core';

import { bodyDialogButton, click, setupCookingModeView as setup, text } from '../../testing/cooking-mode-view-harness';
import { createDependencyFreeCookingRecipe, createMockCookingRecipe } from '../../testing/mock-cooking-recipe';

describe('CookingModeView', () => {
  const recipe = createMockCookingRecipe();
  // Navigation/rendering specs isolate their concern from the step-dependency surfaces (step-2 depends on step-1).
  const dependencyFreeRecipe = createDependencyFreeCookingRecipe();

  it('should render the two-row header, middle-dot step counter, and step-scoped scaled ingredients from history.state', async () => {
    const { el, httpTesting } = await setup({ state: { cookPortions: 4, returnTo: '/meal-plan' } });

    // Prototype hierarchy: row 1 = minimize + title; row 2 = the "Step X of N · label" h1 + tools.
    expect(text(el, 'cooking-title')).toBe('Shakshuka with Feta');
    expect(text(el, 'cooking-step-counter')).toBe('Step 1 of 3 · Simmer sauce');
    expect(el.querySelector('h1')?.textContent).toContain('Step 1 of 3 · Simmer sauce');
    expect(el.querySelector('h1')?.textContent).not.toContain('Shakshuka with Feta');

    const quantities = Array.from(el.querySelectorAll('[data-testid="cooking-step-ingredient-quantity"]')).map(node =>
      node.textContent?.trim()
    );
    expect(quantities).toEqual(['800 g', '20 ml']);
    const names = Array.from(el.querySelectorAll('.cooking-ingredient-name')).map(node => node.textContent?.trim());
    expect(names).toEqual(['Chopped tomatoes', 'Olive oil']);

    const mentions = Array.from(el.querySelectorAll('[data-testid="cooking-step-mention"]')).map(node =>
      node.textContent?.trim()
    );
    expect(mentions).toEqual(['20 ml Olive oil', '800 g Chopped tomatoes']);
    expect(text(el, 'cooking-step-text')).not.toContain('@{ing:');

    httpTesting.verify();
  });

  it('should render zero macro UI regardless of stored ingredient macros', async () => {
    const { el, httpTesting } = await setup();

    expect(el.querySelector('[data-testid="macro-pill"]')).toBeNull();
    expect(el.textContent).not.toContain('kcal');
    expect(el.textContent).not.toContain('Macros');

    httpTesting.verify();
  });

  it('should render the Notes button calm without a family note', async () => {
    const { el, httpTesting } = await setup();

    const notesButton = el.querySelector('[data-testid="cooking-notes-button"]');
    expect(notesButton).not.toBeNull();
    expect(notesButton?.getAttribute('data-color')).toBe('neutral');
    expect(el.querySelector('[data-testid="cooking-notes-indicator"]')).toBeNull();

    httpTesting.verify();
  });

  it('should amber-accent the Notes button and show the indicator when the recipe carries a family note', async () => {
    const { el, httpTesting } = await setup({
      recipe: { ...createMockCookingRecipe(), note: 'Grandma adds cinnamon at the end' },
    });

    const notesButton = el.querySelector('[data-testid="cooking-notes-button"]');
    expect(notesButton?.getAttribute('data-color')).toBe('warning');
    expect(el.querySelector('[data-testid="cooking-notes-indicator"]')).not.toBeNull();

    httpTesting.verify();
  });

  it('should keep the Notes button calm for a whitespace-only family note', async () => {
    const { el, httpTesting } = await setup({ recipe: { ...createMockCookingRecipe(), note: '   ' } });

    const notesButton = el.querySelector('[data-testid="cooking-notes-button"]');
    expect(notesButton?.getAttribute('data-color')).toBe('neutral');
    expect(el.querySelector('[data-testid="cooking-notes-indicator"]')).toBeNull();
    httpTesting.verify();
  });

  it('should open the family-note dialog from the header Notes button', async () => {
    const { el, httpTesting } = await setup({
      recipe: { ...createMockCookingRecipe(), note: 'Grandma adds cinnamon at the end' },
    });

    click(el, 'cooking-notes-button');

    // The dialog mounts on document.body (outside the fixture); read mode presents the note.
    const display = document.body.querySelector('[data-testid="cooking-notes-display"]');
    expect(display?.textContent).toContain('Grandma adds cinnamon at the end');

    bodyDialogButton('cooking-notes-close-button')?.click();
    httpTesting.verify();
  });

  it('should default cookPortions to baseServings and returnTo to the recipe Kartka on a direct visit', async () => {
    const { el, fixture, httpTesting, navigateByUrlSpy } = await setup({ state: null });

    const quantities = Array.from(el.querySelectorAll('[data-testid="cooking-step-ingredient-quantity"]')).map(node =>
      node.textContent?.trim()
    );
    expect(quantities).toEqual(['400 g', '10 ml']);

    click(el, 'cooking-close-button');
    await fixture.whenStable();
    expect(navigateByUrlSpy).toHaveBeenCalledWith(`/recipes/${recipe.id}`);

    httpTesting.verify();
  });

  it('should omit the step label after the counter and the ingredient card for a step without ingredients', async () => {
    const { el, fixture, httpTesting } = await setup({ recipe: dependencyFreeRecipe });

    click(el, 'cooking-next-button');
    click(el, 'cooking-next-button');
    await fixture.whenStable();

    expect(text(el, 'cooking-step-counter')).toBe('Step 3 of 3');
    expect(el.querySelector('[data-testid="cooking-step-ingredients"]')).toBeNull();
    expect(text(el, 'cooking-step-text')).toBe('Serve hot with crusty bread.');

    httpTesting.verify();
  });

  it('should navigate to the validated returnTo on Close', async () => {
    const { el, fixture, httpTesting, navigateByUrlSpy } = await setup({ state: { returnTo: '/meal-plan' } });

    click(el, 'cooking-close-button');
    await fixture.whenStable();
    expect(navigateByUrlSpy).toHaveBeenCalledWith('/meal-plan');

    httpTesting.verify();
  });

  it('should minimize to the resolved returnTo without clearing the session when no in-app history exists', async () => {
    const { el, fixture, httpTesting, navigateByUrlSpy, store } = await setup();

    click(el, 'cooking-minimize-button');
    await fixture.whenStable();

    // A direct visit has no in-app history to go back to: fall back to the recipe Kartka.
    expect(navigateByUrlSpy).toHaveBeenCalledWith(`/recipes/${recipe.id}`);
    // Minimize keeps the session alive: no confirmation dialog, no clearSession.
    expect(store.recipe()).not.toBeNull();
    expect(bodyDialogButton('cooking-session-confirm-accept-button')).toBeNull();

    httpTesting.verify();
  });

  it('should navigate back without clearing the session when in-app navigation history exists', async () => {
    const backSpy = vi.spyOn(history, 'back').mockImplementation(() => {});
    const { el, fixture, httpTesting, navigateByUrlSpy, store } = await setup({
      providers: [{ provide: NavigationHistoryService, useValue: { hasInAppHistory: true } }],
    });

    click(el, 'cooking-minimize-button');
    await fixture.whenStable();

    expect(backSpy).toHaveBeenCalledTimes(1);
    expect(navigateByUrlSpy).not.toHaveBeenCalled();
    expect(store.recipe()).not.toBeNull();

    backSpy.mockRestore();
    httpTesting.verify();
  });

  it('should clear the session and navigate to the validated returnTo on Finish! on the last step', async () => {
    const { el, fixture, httpTesting, navigateByUrlSpy, store } = await setup({
      recipe: dependencyFreeRecipe,
      state: { returnTo: '/meal-plan' },
    });

    click(el, 'cooking-next-button');
    click(el, 'cooking-next-button');
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="cooking-next-button"]')).toBeNull();
    expect(el.querySelector('[data-testid="cooking-finish-button"]')).not.toBeNull();

    click(el, 'cooking-finish-button');
    await fixture.whenStable();
    expect(navigateByUrlSpy).toHaveBeenCalledWith('/meal-plan');
    expect(store.recipe()).toBeNull();

    httpTesting.verify();
  });

  it('should reflect completion in the all-steps sheet after advancing with Next', async () => {
    const { el, fixture, httpTesting } = await setup({ recipe: dependencyFreeRecipe });

    // step-1 carries timerSeconds: Next skips its completion mark (#37 close-out guard) —
    // it completes on timer expiry instead.
    click(el, 'cooking-next-button');
    await fixture.whenStable();

    // step-2 has no timer: leaving it behind completes it.
    click(el, 'cooking-next-button');
    await fixture.whenStable();

    click(el, 'cooking-all-steps-button');
    await fixture.whenStable();
    const doneSteps = el.querySelectorAll('[data-testid="cooking-sheet-step"].cooking-sheet-step-done');
    expect(doneSteps.length).toBe(1);
    expect(doneSteps[0]?.textContent).toContain('Set eggs');

    httpTesting.verify();
  });

  it('should hide the redundant default-style label in the all-steps sheet', async () => {
    const { el, fixture, httpTesting } = await setup({
      recipe: createMockCookingRecipe({
        steps: [
          { id: 'step-1', order: 0, label: 'Step 1', stepText: 'First.', isBackground: false, ingredientIds: [] },
          { id: 'step-2', order: 1, label: 'Krok 2', stepText: 'Second.', isBackground: false, ingredientIds: [] },
          { id: 'step-3', order: 2, label: 'Season', stepText: 'Third.', isBackground: false, ingredientIds: [] },
        ],
      }),
    });

    click(el, 'cooking-all-steps-button');
    await fixture.whenStable();

    const steps = el.querySelectorAll('[data-testid="cooking-sheet-step"]');
    // "Step 1" at position 1 and "Krok 2" at position 2 repeat their default names: hidden,
    // the number badge carries them; only the distinct label renders.
    expect(steps[0]?.querySelector('.sheet-step-label')).toBeNull();
    expect(steps[1]?.querySelector('.sheet-step-label')).toBeNull();
    expect(steps[2]?.querySelector('.sheet-step-label')?.textContent?.trim()).toBe('Season');

    httpTesting.verify();
  });

  it('should not render a step-progress strip in the footer or the header', async () => {
    const { el, httpTesting } = await setup();

    // The "All steps" drawer is the only step sheet; the footer keeps Previous / Next / Finish.
    const footer = el.querySelector('.cooking-footer');
    expect(footer).not.toBeNull();
    expect(footer?.querySelector('[data-testid="cooking-strip"]')).toBeNull();
    expect(footer?.querySelector('.cooking-strip')).toBeNull();
    expect(el.querySelector('.cooking-header')?.querySelector('[data-testid="cooking-strip"]')).toBeNull();
    expect(el.querySelector('[data-testid="cooking-mark-done-button"]')).toBeNull();

    httpTesting.verify();
  });

  it('should open the read-only all-steps sheet in zen-drawer with numbers, labels, timer badge, and text, and close it via Escape', async () => {
    const { el, fixture, httpTesting, store } = await setup();

    click(el, 'cooking-all-steps-button');
    await fixture.whenStable();

    const sheet = el.querySelector<HTMLDialogElement>('zen-drawer dialog.zen-drawer');
    expect(sheet).not.toBeNull();
    expect(sheet?.hasAttribute('open')).toBe(true);
    expect(sheet?.getAttribute('data-side')).toBe('right');

    const steps = el.querySelectorAll('[data-testid="cooking-sheet-step"]');
    expect(steps.length).toBe(3);
    expect(steps[0]?.textContent).toContain('Simmer sauce');
    expect(steps[0]?.textContent).toContain('6 min timer');
    expect(steps[0]?.textContent).toContain('10 ml Olive oil');
    // Step 3 carries no label: the number badge already says "3", so no redundant label text.
    expect(steps[2]?.querySelector('.sheet-step-label')).toBeNull();
    expect(steps[2]?.querySelector('.sheet-step-number')?.textContent?.trim()).toBe('3');
    expect(steps[2]?.textContent).toContain('Serve hot with crusty bread.');

    expect(sheet?.querySelectorAll('button').length).toBe(1);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(store.isAllStepsOpen()).toBe(false);
    await new Promise(resolve => setTimeout(resolve, 400));
    expect(sheet?.hasAttribute('open')).toBe(false);

    httpTesting.verify();
  });

  it('should close the all-steps sheet via a backdrop click and the sheet close button', async () => {
    const { el, fixture, httpTesting, store } = await setup();

    click(el, 'cooking-all-steps-button');
    await fixture.whenStable();
    const drawerDialog = el.querySelector<HTMLDialogElement>('zen-drawer dialog.zen-drawer');
    expect(drawerDialog).not.toBeNull();
    // A pointerdown + click landing on the <dialog> backdrop itself dismisses ZenDrawer.
    const pdEvent = new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 });
    Object.defineProperty(pdEvent, 'target', { value: drawerDialog });
    drawerDialog?.dispatchEvent(pdEvent);
    const clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true });
    Object.defineProperty(clickEvent, 'target', { value: drawerDialog });
    drawerDialog?.dispatchEvent(clickEvent);
    await fixture.whenStable();
    expect(store.isAllStepsOpen()).toBe(false);
    expect(drawerDialog?.getAttribute('data-closing')).toBe('true');

    click(el, 'cooking-all-steps-button');
    await fixture.whenStable();
    expect(store.isAllStepsOpen()).toBe(true);
    click(el, 'cooking-sheet-close-button');
    await fixture.whenStable();
    expect(store.isAllStepsOpen()).toBe(false);
    expect(drawerDialog?.getAttribute('data-closing')).toBe('true');

    httpTesting.verify();
  });

  it('should step forward and backward with ArrowRight and ArrowLeft keyboard shortcuts', async () => {
    const { el, fixture, httpTesting } = await setup();

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await fixture.whenStable();
    expect(text(el, 'cooking-step-counter')).toBe('Step 2 of 3 · Set eggs');

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    await fixture.whenStable();
    expect(text(el, 'cooking-step-counter')).toBe('Step 1 of 3 · Simmer sauce');

    httpTesting.verify();
  });

  it('should ignore arrow navigation while the all-steps sheet is open and close it with Escape without exiting', async () => {
    const { el, fixture, httpTesting, navigateByUrlSpy, store } = await setup({ state: { returnTo: '/meal-plan' } });

    click(el, 'cooking-all-steps-button');
    await fixture.whenStable();

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await fixture.whenStable();
    expect(text(el, 'cooking-step-counter')).toBe('Step 1 of 3 · Simmer sauce');
    expect(el.querySelector('zen-drawer dialog.zen-drawer')?.hasAttribute('open')).toBe(true);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(store.isAllStepsOpen()).toBe(false);
    expect(navigateByUrlSpy).not.toHaveBeenCalled();

    httpTesting.verify();
  });

  it('should exit cooking mode on Escape when no dialog is open', async () => {
    const { fixture, httpTesting, navigateByUrlSpy } = await setup({ state: { returnTo: '/meal-plan' } });

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();

    expect(navigateByUrlSpy).toHaveBeenCalledWith('/meal-plan');
    httpTesting.verify();
  });

  it('should show a farewell toast and leave cooking mode on Finish!', async () => {
    const { el, fixture, httpTesting, store, navigateByUrlSpy } = await setup({ state: { returnTo: '/recipes' } });
    const toastSpy = vi.spyOn(TestBed.inject(ZenToastService), 'show');

    // Finish! only renders on the last step.
    store.goToStep(2);
    await fixture.whenStable();

    click(el, 'cooking-finish-button');
    await fixture.whenStable();

    expect(toastSpy).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Enjoy! Cooking finished.', variant: 'success' })
    );
    expect(navigateByUrlSpy).toHaveBeenCalledWith('/recipes');
    httpTesting.verify();
  });

  it('should show the loading state while the recipe request is pending', async () => {
    // `expectOne` consumes the pending request: reuse the `TestRequest` captured during setup.
    const { el, fixture, httpTesting, request } = await setup({ skipFlush: true });

    expect(el.querySelector('[data-testid="cooking-loading"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="cooking-step-text"]')).toBeNull();

    request?.flush(recipe);
    await fixture.whenStable();

    expect(el.querySelector('[data-testid="cooking-loading"]')).toBeNull();
    expect(el.querySelector('[data-testid="cooking-step-text"]')).not.toBeNull();

    httpTesting.verify();
  });

  it('should render a clear error state with a working back button when the recipe is missing', async () => {
    const { el, fixture, httpTesting, navigateByUrlSpy } = await setup({
      error: { status: 404, statusText: 'Not Found' },
    });

    expect(el.querySelector('[data-testid="cooking-error"]')?.textContent).toContain('Recipe not found.');
    expect(el.querySelector('[data-testid="cooking-step-text"]')).toBeNull();

    click(el, 'cooking-error-back-button');
    await fixture.whenStable();
    // The missing recipe's own Kartka would 404 too, so Back falls back to the cookbook.
    expect(navigateByUrlSpy).toHaveBeenCalledWith('/recipes');

    httpTesting.verify();
  });
});
