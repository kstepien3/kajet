import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import type { RecipeResponse, UserProfile } from '@kajet/shared-contracts';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import { vi } from 'vitest';

import { AuthStore, createMockUserProfile } from '@/core';

import { secondsToTimeInput, timeInputToSeconds } from '../../models/recipe-editor.form';
import { normalizeRecipeTag } from '../../models/recipe-editor.meta';
import { createMockOriginalRecipe, createMockRecipe } from '../../testing/mock-recipe';
import RecipeEditorView from './recipe-editor';

describe('RecipeEditorView', () => {
  const existingImported = createMockRecipe();
  const existingOriginal = createMockOriginalRecipe();

  async function setup(options?: { recipeId?: string; recipe?: RecipeResponse; profile?: Partial<UserProfile> }) {
    const paramMap$ = new BehaviorSubject(convertToParamMap(options?.recipeId ? { id: options.recipeId } : {}));

    await TestBed.configureTestingModule({
      imports: [RecipeEditorView],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { paramMap: paramMap$.asObservable() },
        },
      ],
    }).compileComponents();

    const authStore = TestBed.inject(AuthStore);
    const httpTesting = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const hydratePromise = firstValueFrom(authStore.hydrateSession());
    httpTesting.expectOne('/api/auth/me').flush(createMockUserProfile(options?.profile));
    await hydratePromise;

    const fixture = TestBed.createComponent(RecipeEditorView);
    if (options?.recipeId) {
      const req = httpTesting.expectOne(`/api/recipes/${options.recipeId}`);
      req.flush(options.recipe ?? existingImported);
    }
    await fixture.whenStable();

    return {
      fixture,
      el: fixture.nativeElement as HTMLElement,
      authStore,
      httpTesting,
      router,
      navigateSpy,
    };
  }

  function setInputValue(el: HTMLElement, id: string, value: string): void {
    const input = el.querySelector<HTMLInputElement>(`#${id}`);
    if (!input) throw new Error(`Expected input #${id}`);
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  function setTextareaValue(el: HTMLElement, id: string, value: string): void {
    const target = el.querySelector<HTMLElement>(`#${id}`);
    if (!target) throw new Error(`Expected field #${id}`);
    if (target instanceof HTMLTextAreaElement) {
      target.value = value;
      target.dispatchEvent(new Event('input'));
      return;
    }
    target.textContent = value;
    target.dispatchEvent(new Event('input', { bubbles: true }));
  }

  it('should validate required/cross-field inputs via Signal Forms and create a new original recipe via POST /api/recipes', async () => {
    const { fixture, el, httpTesting, navigateSpy } = await setup({ profile: { appMode: 'simple' } });

    expect(el.querySelector('[data-testid="recipe-editor-macros-section"]')).toBeNull();

    setInputValue(el, 'recipe-active-time', '30');
    setInputValue(el, 'recipe-total-time', '15');
    setInputValue(el, 'recipe-base-servings', '0');
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="recipe-editor-submit"]')?.click();
    await fixture.whenStable();

    httpTesting.expectNone('/api/recipes');
    expect(el.textContent).toContain('This field is required');
    expect(el.textContent).toContain('Total time cannot be less than active time');
    expect(el.textContent).toContain('Value must be greater than 0');

    setInputValue(el, 'recipe-title', 'Sunday Broth');
    setInputValue(el, 'recipe-active-time', '15');
    setInputValue(el, 'recipe-total-time', '90');
    setInputValue(el, 'recipe-base-servings', '4');
    setInputValue(el, 'recipe-source-author', 'Grandma Halina');
    setInputValue(el, 'recipe-source-author-url', 'https://family.example.com/halina');
    el.querySelector<HTMLButtonElement>('[data-testid="editor-slot-breakfast"]')?.click();
    el.querySelector<HTMLButtonElement>('[data-testid="editor-slot-lunch_dinner"]')?.click();
    el.querySelector<HTMLButtonElement>('[data-testid="editor-equipment-pot"]')?.click();
    setInputValue(el, 'recipe-tag-input', 'sunday');
    el.querySelector<HTMLButtonElement>('[data-testid="editor-tag-add"]')?.click();
    setInputValue(el, 'ing-name-0', 'Carrots');
    setInputValue(el, 'ing-qty-0', '300');
    setInputValue(el, 'step-label-0', 'Simmer broth');
    setTextareaValue(el, 'step-text-0', 'Simmer ');
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid^="editor-step-0-ing-"]')?.click();
    await fixture.whenStable();

    el.querySelector<HTMLElement>('[data-testid="step-mention-editor"] .step-mention-token')?.click();
    await fixture.whenStable();
    const qtyInput = el.querySelector<HTMLInputElement>('[data-testid="step-mention-qty-input"] input');
    if (qtyInput) {
      qtyInput.value = '150';
      qtyInput.dispatchEvent(new Event('input'));
    }
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="recipe-editor-submit"]')?.click();
    await fixture.whenStable();

    const postReq = httpTesting.expectOne('/api/recipes');
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.body).toMatchObject({
      title: 'Sunday Broth',
      sourceType: 'original',
      isPublic: false,
      sourceAuthor: 'Grandma Halina',
      sourceAuthorUrl: 'https://family.example.com/halina',
      defaultSlots: ['breakfast', 'lunch_dinner'],
      tags: ['#sunday'],
      activeTimeMinutes: 15,
      totalTimeMinutes: 90,
      baseServings: 4,
      equipment: ['pot'],
    });
    expect(postReq.request.body.steps[0].ingredientIds).toHaveLength(1);
    expect(postReq.request.body.steps[0].stepText).toMatch(/^Simmer @\{ing:[^|]+\|150\}$/);
    postReq.flush({ ...existingOriginal, id: '33333333-3333-4333-8333-333333333333', title: 'Sunday Broth' });
    await fixture.whenStable();

    expect(navigateSpy).toHaveBeenCalledWith(['/recipes', '33333333-3333-4333-8333-333333333333']);
    httpTesting.verify();
  });

  it('should pre-populate Edit mode from API (including HH:MM:SS timer) and submit PATCH /api/recipes/:id including Macro Mode overrides', async () => {
    const timedRecipe: RecipeResponse = {
      ...existingImported,
      steps: existingImported.steps.map((step, index) => (index === 0 ? { ...step, timerSeconds: 360 } : step)),
    };
    const { fixture, el, httpTesting, navigateSpy } = await setup({
      recipeId: timedRecipe.id,
      recipe: timedRecipe,
      profile: { appMode: 'macro' },
    });

    const titleInput = el.querySelector<HTMLInputElement>('#recipe-title');
    expect(titleInput?.value).toBe('Shakshuka with Feta');
    expect(el.querySelector<HTMLInputElement>('#step-timer-0')?.value).toBe('00:06:00');
    expect(el.querySelector('[data-testid="editor-imported-privacy-lock"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="recipe-editor-macros-section"]')).not.toBeNull();

    setInputValue(el, 'recipe-title', 'Shakshuka Deluxe');
    setInputValue(el, 'recipe-macro-kcal', '420');
    setInputValue(el, 'recipe-macro-protein', '24');
    setInputValue(el, 'recipe-macro-carbs', '28');
    setInputValue(el, 'recipe-macro-fat', '22');
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="recipe-editor-submit"]')?.click();
    await fixture.whenStable();

    const patchReq = httpTesting.expectOne(`/api/recipes/${existingImported.id}`);
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body).toMatchObject({
      title: 'Shakshuka Deluxe',
      sourceType: 'imported',
      isPublic: false,
      perPortionMacrosOverride: {
        kcal: 420,
        proteinG: 24,
        carbsG: 28,
        fatG: 22,
      },
    });
    patchReq.flush({ ...existingImported, title: 'Shakshuka Deluxe' });
    await fixture.whenStable();

    expect(navigateSpy).toHaveBeenCalledWith(['/recipes', existingImported.id]);
    httpTesting.verify();
  });

  it('should validate imported sourceUrl, support multi-line ingredient paste, tags, equipment, and earlier step dependency', async () => {
    const { fixture, el, httpTesting } = await setup({ profile: { appMode: 'simple' } });

    el.querySelector<HTMLButtonElement>('[data-testid="editor-origin-imported"]')?.click();
    await fixture.whenStable();

    expect(el.querySelector('[data-testid="editor-imported-privacy-lock"]')).not.toBeNull();
    expect(el.textContent?.toLowerCase()).not.toContain('publish publicly');

    setInputValue(el, 'recipe-title', 'Imported Ramen');
    setInputValue(el, 'recipe-source-url', 'not-a-valid-url');
    setTextareaValue(el, 'step-text-0', 'Heat broth.');
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="editor-paste-ingredients-toggle"]')?.click();
    await fixture.whenStable();
    setTextareaValue(el, 'recipe-paste-ingredients', '400 ml Vegetable stock\n2 pcs Soft-boiled eggs');
    el.querySelector<HTMLButtonElement>('[data-testid="editor-paste-apply"]')?.click();
    await fixture.whenStable();

    expect(el.querySelectorAll('[data-testid^="editor-ingredient-row-"]').length).toBe(2);
    expect(el.querySelector<HTMLInputElement>('#ing-name-0')?.value).toBe('Vegetable stock');
    expect(el.querySelector<HTMLInputElement>('#ing-name-1')?.value).toBe('Soft-boiled eggs');

    el.querySelector<HTMLButtonElement>('[data-testid="editor-suggested-tag-#quick"]')?.click();
    el.querySelector<HTMLButtonElement>('[data-testid="editor-equipment-pan"]')?.click();
    el.querySelector<HTMLButtonElement>('[data-testid="editor-add-step"]')?.click();
    await fixture.whenStable();

    const step1DepSelect = el.querySelector<HTMLSelectElement>('#step-dependency-1');
    expect(step1DepSelect?.options.length).toBe(2);
    if (step1DepSelect) {
      step1DepSelect.value = step1DepSelect.options[1]?.value ?? '';
      step1DepSelect.dispatchEvent(new Event('change'));
    }
    setInputValue(el, 'step-timer-1', '00:03:00');
    setTextareaValue(el, 'step-text-1', 'Add eggs to bowl.');
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="recipe-editor-submit"]')?.click();
    await fixture.whenStable();

    httpTesting.expectNone('/api/recipes');
    expect(el.textContent).toContain('Enter a valid URL');

    setInputValue(el, 'recipe-source-url', 'https://example.com/ramen');
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="recipe-editor-submit"]')?.click();
    await fixture.whenStable();

    const postReq = httpTesting.expectOne('/api/recipes');
    expect(postReq.request.body).toMatchObject({
      title: 'Imported Ramen',
      sourceType: 'imported',
      isPublic: false,
      sourceUrl: 'https://example.com/ramen',
      tags: ['#quick'],
      equipment: ['pan'],
    });
    expect(postReq.request.body.steps[1].timerSeconds).toBe(180);
    expect(postReq.request.body.steps[1].dependsOnStepId).toBe(postReq.request.body.steps[0].id);

    postReq.flush({ ...existingImported, id: '44444444-4444-4444-8444-444444444444' });
    await fixture.whenStable();
    httpTesting.verify();
  });

  it('should block submit when ingredients or steps are empty and surface 400/403 API errors cleanly', async () => {
    const { fixture, el, httpTesting, navigateSpy } = await setup();

    el.querySelector<HTMLButtonElement>('[data-testid="editor-remove-ingredient-0"]')?.click();
    el.querySelector<HTMLButtonElement>('[data-testid="editor-remove-step-0"]')?.click();
    setInputValue(el, 'recipe-title', 'Empty Lists Dish');
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="recipe-editor-submit"]')?.click();
    await fixture.whenStable();

    httpTesting.expectNone('/api/recipes');
    expect(el.querySelector('[data-testid="editor-ingredients-error"]')?.textContent).toContain('Add at least 1 item');
    expect(el.querySelector('[data-testid="editor-steps-error"]')?.textContent).toContain('Add at least 1 item');

    el.querySelector<HTMLButtonElement>('[data-testid="editor-add-ingredient"]')?.click();
    el.querySelector<HTMLButtonElement>('[data-testid="editor-add-step"]')?.click();
    await fixture.whenStable();

    setInputValue(el, 'ing-name-0', 'Water');
    setInputValue(el, 'ing-qty-0', '200');
    setTextareaValue(el, 'step-text-0', 'Boil water.');
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="recipe-editor-submit"]')?.click();
    await fixture.whenStable();

    const badReq = httpTesting.expectOne('/api/recipes');
    badReq.flush(
      {
        code: 'IMPORTED_RECIPE_PRIVATE',
        message: 'Imported recipes are strictly private and cannot be published',
      },
      { status: 400, statusText: 'Bad Request' }
    );
    await fixture.whenStable();

    expect(el.querySelector('[data-testid="recipe-editor-submit-error"]')?.textContent).toContain(
      'Imported recipes are strictly private and cannot be published'
    );
    expect(navigateSpy).not.toHaveBeenCalled();
    httpTesting.verify();
  });

  it('should convert step timer seconds to and from HH:MM:SS time input values', () => {
    expect(secondsToTimeInput(null)).toBe('');
    expect(secondsToTimeInput(0)).toBe('');
    expect(secondsToTimeInput(360)).toBe('00:06:00');
    expect(secondsToTimeInput(3723)).toBe('01:02:03');

    expect(timeInputToSeconds('')).toBeUndefined();
    expect(timeInputToSeconds('00:00:00')).toBeUndefined();
    expect(timeInputToSeconds('00:06:00')).toBe(360);
    expect(timeInputToSeconds('01:02:03')).toBe(3723);
    expect(timeInputToSeconds('00:05')).toBe(300);
    expect(timeInputToSeconds('invalid')).toBeUndefined();
  });

  it('should show a clock-icon timer summary next to the Preparation steps heading when steps carry timers', async () => {
    const { fixture, el } = await setup();

    expect(el.querySelector('[data-testid="editor-steps-timer-summary"]')).toBeNull();

    setInputValue(el, 'step-timer-0', '00:06:00');
    el.querySelector<HTMLButtonElement>('[data-testid="editor-add-step"]')?.click();
    await fixture.whenStable();
    setInputValue(el, 'step-timer-1', '00:03:30');
    await fixture.whenStable();

    const summary = el.querySelector('[data-testid="editor-steps-timer-summary"]');
    expect(summary).not.toBeNull();
    expect(summary?.querySelector('zen-icon svg')).not.toBeNull();
    expect(summary?.textContent).toContain('Step timers: 2');
    expect(summary?.textContent).toContain('00:09:30');
  });

  it('should block submit and flag partially typed step timers instead of silently dropping them', async () => {
    const { fixture, el, httpTesting } = await setup();

    setInputValue(el, 'recipe-title', 'Partial Timer');
    setInputValue(el, 'ing-name-0', 'Water');
    setTextareaValue(el, 'step-text-0', 'Boil.');
    await fixture.whenStable();

    const timer = el.querySelector<HTMLInputElement>('#step-timer-0');
    if (!timer) throw new Error('Expected input #step-timer-0');
    // A partially typed time input (e.g. minutes only) emits NO input events in
    // Chromium and sanitises the value to '' with validity.badInput = true; jsdom
    // cannot produce that, so stub the native validity flag the component reads
    // on input/blur and drive the blur path the real gesture takes.
    Object.defineProperty(timer, 'validity', { configurable: true, value: { badInput: true } });
    timer.value = '';
    timer.dispatchEvent(new Event('blur'));
    await fixture.whenStable();

    expect(el.querySelector('[data-testid="zen-input-bad-input"]')?.textContent).toContain(
      'Complete or clear this timer'
    );

    el.querySelector<HTMLButtonElement>('[data-testid="recipe-editor-submit"]')?.click();
    await fixture.whenStable();

    httpTesting.expectNone('/api/recipes');
    expect(el.querySelector('[data-testid="editor-steps-error"]')?.textContent).toContain('step 1');

    Object.defineProperty(timer, 'validity', { configurable: true, value: { badInput: false } });
    timer.value = '00:06:00';
    timer.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    el.querySelector<HTMLButtonElement>('[data-testid="recipe-editor-submit"]')?.click();
    await fixture.whenStable();

    const postReq = httpTesting.expectOne('/api/recipes');
    expect(postReq.request.body.steps[0].timerSeconds).toBe(360);
    postReq.flush({ ...existingOriginal, id: '55555555-5555-4555-8555-555555555555', title: 'Partial Timer' });
    await fixture.whenStable();
    httpTesting.verify();
  });

  it('should render zen-details disclosures, zen-chip controls, and normalize custom tags', async () => {
    const { el } = await setup();

    expect(el.querySelectorAll('zen-details').length).toBe(2);
    expect(el.querySelectorAll('.optional-disclosure').length).toBe(0);
    expect(el.querySelectorAll('button[zen-chip]').length).toBeGreaterThanOrEqual(4);

    expect(normalizeRecipeTag('quick')).toBe('#quick');
    expect(normalizeRecipeTag('##quick,')).toBe('#quick');
    expect(normalizeRecipeTag('   ###  ')).toBe('');
  });

  it('should preserve and update sourceAuthorUrl when editing an original recipe', async () => {
    const linkedOriginal: RecipeResponse = {
      ...existingOriginal,
      sourceAuthorUrl: 'https://family.example.com/halina',
    };
    const { fixture, el, httpTesting } = await setup({
      recipeId: linkedOriginal.id,
      recipe: linkedOriginal,
    });

    expect(el.querySelector<HTMLInputElement>('#recipe-source-author-url')?.value).toBe(
      'https://family.example.com/halina'
    );

    el.querySelector<HTMLButtonElement>('[data-testid="recipe-editor-submit"]')?.click();
    await fixture.whenStable();

    const patchReq = httpTesting.expectOne(`/api/recipes/${linkedOriginal.id}`);
    expect(patchReq.request.body).toMatchObject({
      sourceType: 'original',
      sourceAuthor: 'Grandma Halina',
      sourceAuthorUrl: 'https://family.example.com/halina',
      sourceUrl: null,
    });
    patchReq.flush(linkedOriginal);
    await fixture.whenStable();
    httpTesting.verify();
  });
});
