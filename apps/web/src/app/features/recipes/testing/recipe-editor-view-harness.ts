import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import type { RecipeResponse, UserProfile } from '@kajet/shared-contracts';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import { type MockInstance, vi } from 'vitest';

import { AuthStore, createMockUserProfile } from '@/core';

import RecipeEditorView from '../views/recipe-editor/recipe-editor';
import { createMockOriginalRecipe, createMockRecipe } from './mock-recipe';

export const existingImported = createMockRecipe();
export const existingOriginal = createMockOriginalRecipe();

export interface RecipeEditorViewHarness {
  readonly fixture: ComponentFixture<RecipeEditorView>;
  readonly el: HTMLElement;
  readonly authStore: InstanceType<typeof AuthStore>;
  readonly httpTesting: HttpTestingController;
  readonly router: Router;
  readonly navigateSpy: MockInstance<Router['navigate']>;
}

export interface RecipeEditorViewSetupOptions {
  recipeId?: string;
  recipe?: RecipeResponse;
  profile?: Partial<UserProfile>;
}

/** Mounts RecipeEditorView with auth hydrated and (optionally) an edit-mode recipe flushed. */
export async function setupRecipeEditorView(
  options: RecipeEditorViewSetupOptions = {}
): Promise<RecipeEditorViewHarness> {
  const paramMap$ = new BehaviorSubject(convertToParamMap(options.recipeId ? { id: options.recipeId } : {}));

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
  httpTesting.expectOne('/api/auth/me').flush(createMockUserProfile(options.profile));
  await hydratePromise;

  const fixture = TestBed.createComponent(RecipeEditorView);
  if (options.recipeId) {
    const req = httpTesting.expectOne(`/api/recipes/${options.recipeId}`);
    req.flush(options.recipe ?? existingImported);
  }
  await fixture.whenStable();

  return { fixture, el: rootElementOf(fixture), authStore, httpTesting, router, navigateSpy };
}

/** Types the fixture's `any`-typed root element without an `as` assertion (production rule). */
function rootElementOf(fixture: { nativeElement: unknown }): HTMLElement {
  const node = fixture.nativeElement;
  if (!(node instanceof HTMLElement)) {
    throw new TypeError('Recipe editor fixture root is not an HTMLElement');
  }
  return node;
}
