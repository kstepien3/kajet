import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import type { RecipeResponse } from '@kajet/shared-contracts';
import { ZEN_DIALOG_REF } from '@ui/dialog';
import { ZenToastService } from '@ui/toast';

import { COOKING_SESSION_STORAGE_KEY } from '../../cooking-session.record';
import { AudioCueService } from '../../services/audio-cue.service';
import { CookingSessionStore } from '../../store/cooking-session.store';
import { createMockCookingRecipe } from '../../testing/mock-cooking-recipe';
import { CookingNotesDialog } from './cooking-notes-dialog';

describe('CookingNotesDialog', () => {
  function setup(recipeNote: string | null) {
    window.localStorage.removeItem(COOKING_SESSION_STORAGE_KEY);

    const closeSpy = vi.fn();
    const recipe: RecipeResponse = { ...createMockCookingRecipe(), note: recipeNote };

    TestBed.configureTestingModule({
      imports: [CookingNotesDialog],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AudioCueService,
          useValue: { unlock: vi.fn(), playChime: vi.fn(), cancelChime: vi.fn() },
        },
        { provide: ZEN_DIALOG_REF, useValue: { close: closeSpy } },
      ],
    });

    const store = TestBed.inject(CookingSessionStore);
    const httpTesting = TestBed.inject(HttpTestingController);
    const toastSuccessSpy = vi.spyOn(TestBed.inject(ZenToastService), 'success');
    const toastErrorSpy = vi.spyOn(TestBed.inject(ZenToastService), 'error');

    // Hydrate the real store first: the dialog reads the recipe note at construction.
    store.startSession({ recipeId: recipe.id, cookPortions: null, mode: 'fresh' });
    httpTesting.expectOne(`/api/recipes/${recipe.id}`).flush(recipe);

    const fixture = TestBed.createComponent(CookingNotesDialog);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    // Elements come and go with the read/edit modes, so every lookup re-queries the live DOM
    // after an explicit change-detection pass.
    const display = () => el.querySelector('[data-testid="cooking-notes-display"]');
    const textarea = () => el.querySelector<HTMLTextAreaElement>('[data-testid="cooking-notes-textarea"] textarea');
    const button = (testId: string) => el.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`);
    const refresh = (): void => fixture.detectChanges();
    const typeDraft = (value: string): void => {
      const field = textarea();
      if (!field) throw new Error('expected the editor to be open');
      field.value = value;
      field.dispatchEvent(new Event('input'));
      refresh();
    };

    return {
      el,
      display,
      textarea,
      button,
      refresh,
      typeDraft,
      recipe,
      closeSpy,
      httpTesting,
      toastSuccessSpy,
      toastErrorSpy,
    };
  }

  afterEach(() => {
    vi.useRealTimers();
    // Specs share one jsdom environment: never leak a persisted session into the next file.
    window.localStorage.removeItem(COOKING_SESSION_STORAGE_KEY);
  });

  it('should present an existing note in read mode and prefill the editor on Edit', () => {
    const { display, textarea, button, refresh, httpTesting } = setup('Grandma adds cinnamon at the end');

    expect(display()?.textContent).toContain('Grandma adds cinnamon at the end');
    expect(textarea()).toBeNull();

    button('cooking-notes-edit-button')?.click();
    refresh();

    expect(display()).toBeNull();
    expect(textarea()?.value).toBe('Grandma adds cinnamon at the end');
    httpTesting.verify();
  });

  it('should open directly in edit mode without a note and show the empty state after Cancel', () => {
    const { display, textarea, button, refresh, httpTesting } = setup(null);

    expect(textarea()).not.toBeNull();

    button('cooking-notes-cancel-button')?.click();
    refresh();

    expect(textarea()).toBeNull();
    expect(display()?.textContent?.trim()).toBe('No note for this recipe yet.');
    httpTesting.verify();
  });

  it('should toast success and close only when the store confirms the save', () => {
    const { button, typeDraft, recipe, closeSpy, httpTesting, toastSuccessSpy, toastErrorSpy } = setup(null);

    typeDraft('Two minutes less in the oven');
    button('cooking-notes-save-button')?.click();

    const req = httpTesting.expectOne(`/api/recipes/${recipe.id}`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ note: 'Two minutes less in the oven' });
    req.flush({ ...recipe, note: 'Two minutes less in the oven' });

    expect(toastSuccessSpy).toHaveBeenCalledWith('Note saved');
    expect(toastErrorSpy).not.toHaveBeenCalled();
    expect(closeSpy).toHaveBeenCalledWith(true);
    httpTesting.verify();
  });

  it('should toast the failure and keep the dialog open when the save fails', () => {
    const { button, typeDraft, recipe, closeSpy, httpTesting, toastSuccessSpy, toastErrorSpy } = setup(null);

    typeDraft('Two minutes less in the oven');
    button('cooking-notes-save-button')?.click();

    const req = httpTesting.expectOne(`/api/recipes/${recipe.id}`);
    req.flush('Note update failed', { status: 500, statusText: 'Server Error' });

    expect(toastErrorSpy).toHaveBeenCalledWith('Could not save the note.');
    expect(toastSuccessSpy).not.toHaveBeenCalled();
    expect(closeSpy).not.toHaveBeenCalled();
    httpTesting.verify();
  });
});
