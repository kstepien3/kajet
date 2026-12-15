import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import type { RecipeResponse, UserProfile } from '@kajet/shared-contracts';
import { ZenToastService } from '@ui/toast';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import { vi } from 'vitest';

import { AuthStore, createMockUserProfile } from '@/core';

import { RecipesStore } from '../../store/recipes.store';
import { createMockOriginalRecipe, createMockRecipe } from '../../testing/mock-recipe';
import RecipeDetailView from './recipe-detail';

describe('RecipeDetailView', () => {
  const importedRecipe = createMockRecipe({
    unitConversions: {
      yieldLabel: '2 portions',
      gramsPerPortion: 340,
      piecesPerPortion: 2,
    },
  });

  const originalRecipe = createMockOriginalRecipe({
    baseServings: 8,
    equipment: ['oven', 'baking_sheet'],
    cachedPerPortionMacros: null,
  });

  async function setup(options?: { recipe?: RecipeResponse; profile?: Partial<UserProfile> }) {
    const recipe = options?.recipe ?? importedRecipe;
    const paramMap$ = new BehaviorSubject(convertToParamMap({ id: recipe.id }));

    await TestBed.configureTestingModule({
      imports: [RecipeDetailView],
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
    const recipesStore = TestBed.inject(RecipesStore);
    const httpTesting = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);
    const transloco = TestBed.inject(TranslocoService);
    const toastService = TestBed.inject(ZenToastService);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const hydratePromise = firstValueFrom(authStore.hydrateSession());
    httpTesting.expectOne('/api/auth/me').flush(createMockUserProfile(options?.profile));
    await hydratePromise;

    const fixture = TestBed.createComponent(RecipeDetailView);
    httpTesting.expectOne(`/api/recipes/${recipe.id}`).flush(recipe);
    await fixture.whenStable();

    return {
      fixture,
      el: fixture.nativeElement as HTMLElement,
      authStore,
      recipesStore,
      httpTesting,
      router,
      transloco,
      toastService,
      navigateSpy,
    };
  }

  it('should render imported attribution, equipment cards, Family Note, ingredients without pantry badge, and ordered micro-steps', async () => {
    const { el, httpTesting } = await setup({ recipe: importedRecipe, profile: { appMode: 'simple' } });

    expect(el.querySelector('h1')?.textContent?.trim()).toBe('Shakshuka with Feta');
    expect(el.querySelector('[data-testid="recipe-attribution-imported"]')).not.toBeNull();
    expect(el.textContent).toContain('Private import');
    expect(el.textContent).toContain('Joanna Nowak');

    const sourceLink = el.querySelector<HTMLAnchorElement>('[data-testid="recipe-source-url-link"]');
    expect(sourceLink?.getAttribute('href')).toBe('https://www.kwestiasmaku.com/przepis/szakszuka-z-feta');
    expect(sourceLink?.textContent).toContain('kwestiasmaku.com');
    expect(sourceLink?.getAttribute('target')).toBe('_blank');

    const authorLink = el.querySelector<HTMLAnchorElement>('[data-testid="recipe-source-author-link"]');
    expect(authorLink?.getAttribute('href')).toBe('https://www.kwestiasmaku.com/autor/joanna-nowak');
    expect(authorLink?.textContent).toContain('Joanna Nowak');
    expect(authorLink?.getAttribute('target')).toBe('_blank');

    expect(el.querySelectorAll('[data-testid="equipment-icon-label"]').length).toBe(2);
    expect(el.querySelector('[data-testid="recipe-family-note"]')?.textContent).toContain(
      'Cook eggs gently over low heat.'
    );
    expect(el.querySelector('[data-testid="ingredient-pantry-badge"]')).toBeNull();

    const stepItems = el.querySelectorAll('[data-testid="recipe-step-item"]');
    expect(stepItems.length).toBe(2);
    expect(stepItems[0]?.textContent).toContain('Simmer sauce');
    expect(stepItems[1]?.textContent).toContain('Set eggs');

    expect(el.querySelector('[data-testid="macro-pill"]')).toBeNull();

    const tagChip = el.querySelector<HTMLButtonElement>('[data-testid="recipe-detail-tag-#quick"]');
    expect(tagChip?.hasAttribute('zen-chip')).toBe(true);
    expect(tagChip?.getAttribute('data-variant')).toBe('filled');
    expect(tagChip?.getAttribute('data-color')).toBe('success');

    httpTesting.verify();
  });

  it('should filter by tag and navigate to /recipes when a hero tag chip is clicked', async () => {
    const { fixture, el, httpTesting, recipesStore, navigateSpy } = await setup({ recipe: importedRecipe });

    el.querySelector<HTMLButtonElement>('[data-testid="recipe-detail-tag-#vegetarian"]')?.click();
    await fixture.whenStable();

    expect(recipesStore.tag()).toBe('#vegetarian');
    expect(navigateSpy).toHaveBeenCalledWith(['/recipes']);
    httpTesting.expectOne(req => req.url === '/api/recipes' && req.params.get('tag') === '#vegetarian').flush([]);
    httpTesting.verify();
  });

  it('should render Own recipe attribution for original recipes and handle null macros in Macro Mode', async () => {
    const { el, httpTesting } = await setup({ recipe: originalRecipe, profile: { appMode: 'macro' } });

    expect(el.querySelector('[data-testid="recipe-attribution-original"]')).not.toBeNull();
    expect(el.textContent).toContain('Own recipe');
    expect(el.textContent).toContain('Recipe by: Grandma Halina');
    expect(el.querySelector('[data-testid="recipe-source-url-link"]')).toBeNull();
    expect(el.querySelector('[data-testid="recipe-source-author-link"]')).toBeNull();
    expect(el.querySelector('[data-testid="macro-pill"]')?.textContent?.trim()).toBe('Macros not provided');
    httpTesting.verify();
  });

  it('should hyperlink sourceAuthorUrl on original recipes and omit link actions for file-imported recipes without sourceUrl', async () => {
    const linkedOriginal = createMockOriginalRecipe({
      sourceAuthorUrl: 'https://family.example.com/halina',
    });
    const { el: originalEl, httpTesting: originalHttp } = await setup({ recipe: linkedOriginal });

    const originalAuthorLink = originalEl.querySelector<HTMLAnchorElement>('[data-testid="recipe-source-author-link"]');
    expect(originalAuthorLink?.getAttribute('href')).toBe('https://family.example.com/halina');
    expect(originalAuthorLink?.textContent).toContain('Grandma Halina');
    originalHttp.verify();

    TestBed.resetTestingModule();

    const fileImported = createMockRecipe({
      id: '33333333-3333-4333-8333-333333333333',
      sourceUrl: null,
      sourceAuthor: null,
      sourceAuthorUrl: null,
    });
    const { el: fileEl, httpTesting: fileHttp } = await setup({ recipe: fileImported });

    expect(fileEl.querySelector('[data-testid="recipe-private-imported-pill"]')).not.toBeNull();
    expect(fileEl.querySelector('[data-testid="recipe-source-icon-tile"]')).not.toBeNull();
    expect(fileEl.querySelector('[data-testid="recipe-source-label"]')?.textContent?.trim()).toBe('Imported recipe');
    expect(fileEl.querySelector('[data-testid="recipe-source-url-link"]')).toBeNull();
    expect(fileEl.querySelector('[data-testid="recipe-copy-source-button"]')).toBeNull();
    expect(fileEl.querySelector('[data-testid="recipe-share-source-button"]')).toBeNull();
    fileHttp.verify();
  });

  it('should rescale ingredients, yield display, and macros via 0.5 stepper and unit select without NaN', async () => {
    const { fixture, el, httpTesting } = await setup({ recipe: importedRecipe, profile: { appMode: 'macro' } });

    const yieldText = (): string => el.querySelector('[data-testid="recipe-yield-display"]')?.textContent?.trim() ?? '';
    const macroText = (): string => el.querySelector('[data-testid="macro-pill"]')?.textContent?.trim() ?? '';
    const firstIngQty = (): string =>
      el.querySelector('[data-testid="recipe-ingredient-quantity"]')?.textContent?.trim() ?? '';

    expect(yieldText()).toBe('2 por.');
    expect(firstIngQty()).toBe('400 g');
    expect(macroText()).toContain('780 kcal');

    el.querySelector<HTMLButtonElement>('[data-testid="recipe-scale-increase"]')?.click();
    await fixture.whenStable();

    expect(yieldText()).toBe('2.5 por.');
    expect(firstIngQty()).toBe('500 g');
    expect(macroText()).toContain('975 kcal');

    const unitSelect = el.querySelector<HTMLSelectElement>('select[aria-label="Display unit"]');
    expect(unitSelect).not.toBeNull();
    if (unitSelect) {
      unitSelect.value = 'g';
      unitSelect.dispatchEvent(new Event('change'));
    }
    await fixture.whenStable();

    expect(yieldText()).toBe('850 g');

    if (unitSelect) {
      unitSelect.value = 'piece';
      unitSelect.dispatchEvent(new Event('change'));
    }
    await fixture.whenStable();

    expect(yieldText()).toBe('5 pcs');

    el.querySelector<HTMLButtonElement>('[data-testid="recipe-scale-decrease"]')?.click();
    await fixture.whenStable();

    expect(yieldText()).toBe('4 pcs');
    expect(firstIngQty()).toBe('400 g');
    expect(yieldText()).not.toContain('NaN');
    httpTesting.verify();
  });

  it('should fetch PDF with portions, unit, and lang and share via navigator.share or fall back to download', async () => {
    const { fixture, el, httpTesting, transloco } = await setup({ recipe: importedRecipe });
    transloco.setActiveLang('pl');
    await fixture.whenStable();

    const shareMock = vi.fn().mockResolvedValue(undefined);
    const canShareMock = vi.fn().mockReturnValue(true);
    Object.defineProperty(navigator, 'canShare', { value: canShareMock, configurable: true });
    Object.defineProperty(navigator, 'share', { value: shareMock, configurable: true });

    el.querySelector<HTMLButtonElement>('[data-testid="recipe-pdf-button"]')?.click();
    await fixture.whenStable();

    const pdfReq = httpTesting.expectOne(
      req =>
        req.url === `/api/recipes/${importedRecipe.id}/pdf` &&
        req.params.get('portions') === '2' &&
        req.params.get('unit') === 'portion' &&
        req.params.get('lang') === 'pl'
    );
    expect(pdfReq.request.responseType).toBe('blob');
    pdfReq.flush(new Blob(['%PDF-1.4'], { type: 'application/pdf' }), {
      headers: { 'Content-Disposition': 'attachment; filename="shakshuka-with-feta.pdf"' },
    });
    await vi.waitFor(() => {
      expect(shareMock).toHaveBeenCalledTimes(1);
    });
    await fixture.whenStable();

    expect(canShareMock).toHaveBeenCalledTimes(1);
    const shareArg = shareMock.mock.calls[0]?.[0] as { files?: File[]; title?: string };
    expect(shareArg.files?.[0]?.name).toBe('shakshuka-with-feta.pdf');
    expect(shareArg.files?.[0]?.type).toBe('application/pdf');
    expect(shareArg.title).toBe('Shakshuka with Feta');

    Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
    const createObjectUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-pdf');
    const revokeObjectUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const anchorClickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    el.querySelector<HTMLButtonElement>('[data-testid="recipe-pdf-button"]')?.click();
    await fixture.whenStable();

    const fallbackReq = httpTesting.expectOne(req => req.url === `/api/recipes/${importedRecipe.id}/pdf`);
    fallbackReq.flush(new Blob(['%PDF-1.4'], { type: 'application/pdf' }));
    await vi.waitFor(() => {
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
    });

    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:mock-pdf');
    httpTesting.verify();
  });

  it('should navigate to /recipes/:id/edit on Edit click and confirm before deleting a recipe', async () => {
    const { fixture, el, httpTesting, navigateSpy } = await setup({ recipe: importedRecipe });

    el.querySelector<HTMLButtonElement>('[data-testid="recipe-edit-button"]')?.click();
    await fixture.whenStable();
    expect(navigateSpy).toHaveBeenCalledWith(['/recipes', importedRecipe.id, 'edit']);

    el.querySelector<HTMLButtonElement>('[data-testid="recipe-delete-button"]')?.click();
    await fixture.whenStable();

    const confirmBtn = document.querySelector<HTMLButtonElement>('[data-testid="delete-recipe-confirm-button"]');
    expect(confirmBtn).not.toBeNull();
    confirmBtn?.click();
    await fixture.whenStable();

    const delReq = httpTesting.expectOne(`/api/recipes/${importedRecipe.id}`);
    expect(delReq.request.method).toBe('DELETE');
    delReq.flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable();

    expect(navigateSpy).toHaveBeenCalledWith(['/recipes']);
    httpTesting.verify();
  });

  it('should navigate to /cook/:id with cookPortions and returnTo in navigation state on Start Cooking', async () => {
    const { fixture, el, httpTesting, navigateSpy } = await setup({ recipe: importedRecipe });

    el.querySelector<HTMLButtonElement>('[data-testid="recipe-start-cooking-button"]')?.click();
    await fixture.whenStable();

    expect(navigateSpy).toHaveBeenCalledWith(['/cook', importedRecipe.id], {
      state: { cookPortions: 2, returnTo: `/recipes/${importedRecipe.id}` },
    });
    httpTesting.verify();
  });

  it('should render inline bold scaled ingredient mentions inside preparation steps without @ prefix', async () => {
    const mentionRecipe: RecipeResponse = {
      ...importedRecipe,
      steps: [
        {
          id: 'step-m1',
          order: 0,
          label: 'Prep',
          stepText: 'Simmer @{ing:ing-1|200} with @{ing:ing-2} gently.',
          isBackground: false,
          ingredientIds: ['ing-1', 'ing-2'],
        },
      ],
    };
    const { fixture, el, httpTesting } = await setup({ recipe: mentionRecipe });

    const stepMentions = () =>
      Array.from(el.querySelectorAll<HTMLElement>('.step-mention-inline')).map(node => node.textContent?.trim());

    expect(stepMentions()).toEqual(['200 g Chopped tomatoes', 'Olive oil']);
    expect(el.querySelector('[data-testid="recipe-step-item"]')?.textContent).not.toContain('@{ing:');
    expect(el.querySelector('[data-testid="recipe-step-item"]')?.textContent).not.toContain('@');

    el.querySelector<HTMLButtonElement>('[data-testid="recipe-scale-increase"]')?.click();
    await fixture.whenStable();

    expect(stepMentions()).toEqual(['250 g Chopped tomatoes', 'Olive oil']);
    httpTesting.verify();
  });

  it('should translate ingredient units and yield piece labels when switching language to Polish', async () => {
    const unitRecipe: RecipeResponse = {
      ...importedRecipe,
      ingredients: [
        {
          id: 'ing-pcs',
          customName: 'Eggs',
          quantity: 2,
          unit: 'pcs',
          aisle: 'dairy',
          optional: false,
          isStaple: false,
        },
        {
          id: 'ing-tbsp',
          customName: 'Butter',
          quantity: 1,
          unit: 'tbsp',
          aisle: 'dairy',
          optional: false,
          isStaple: false,
        },
      ],
    };
    const { fixture, el, httpTesting, transloco } = await setup({ recipe: unitRecipe });
    transloco.setActiveLang('pl');
    await fixture.whenStable();

    const quantities = Array.from(el.querySelectorAll('[data-testid="recipe-ingredient-quantity"]')).map(node =>
      node.textContent?.trim()
    );
    expect(quantities).toEqual(['2 szt.', '1 łyżka']);

    const unitSelect = el.querySelector<HTMLSelectElement>('select');
    if (unitSelect) {
      unitSelect.value = 'piece';
      unitSelect.dispatchEvent(new Event('change'));
    }
    await fixture.whenStable();

    expect(el.querySelector('[data-testid="recipe-yield-display"]')?.textContent?.trim()).toBe('4 szt.');
    httpTesting.verify();
  });
});
