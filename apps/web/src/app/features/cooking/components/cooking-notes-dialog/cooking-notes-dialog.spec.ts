import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { RecipeResponse } from '@kajet/shared-contracts';
import { ZEN_DIALOG_REF } from '@ui/dialog';
import { ZenToastService } from '@ui/toast';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { CookingSessionStore } from '../../store/cooking-session.store';
import { createMockCookingRecipe } from '../../testing/mock-cooking-recipe';
import { CookingNotesDialog } from './cooking-notes-dialog';

describe('CookingNotesDialog', () => {
  function setup(recipeNote: string | null, saveResult = of(true)) {
    const closeSpy = vi.fn();
    const saveSpy = vi.fn(() => saveResult);
    const toastSuccessSpy = vi.fn();
    const toastErrorSpy = vi.fn();
    const recipe: RecipeResponse = { ...createMockCookingRecipe(), note: recipeNote };

    TestBed.configureTestingModule({
      imports: [CookingNotesDialog],
      providers: [
        provideZonelessChangeDetection(),
        { provide: CookingSessionStore, useValue: { recipe: () => recipe, saveFamilyNote: saveSpy } },
        { provide: ZenToastService, useValue: { success: toastSuccessSpy, error: toastErrorSpy } },
        { provide: ZEN_DIALOG_REF, useValue: { close: closeSpy } },
      ],
    });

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

    return { el, display, textarea, button, refresh, typeDraft, closeSpy, saveSpy, toastSuccessSpy, toastErrorSpy };
  }

  it('should present an existing note in read mode and prefill the editor on Edit', () => {
    const { display, textarea, button, refresh } = setup('Grandma adds cinnamon at the end');

    expect(display()?.textContent).toContain('Grandma adds cinnamon at the end');
    expect(textarea()).toBeNull();

    button('cooking-notes-edit-button')?.click();
    refresh();

    expect(display()).toBeNull();
    expect(textarea()?.value).toBe('Grandma adds cinnamon at the end');
  });

  it('should open directly in edit mode without a note and show the empty state after Cancel', () => {
    const { display, textarea, button, refresh } = setup(null);

    expect(textarea()).not.toBeNull();

    button('cooking-notes-cancel-button')?.click();
    refresh();

    expect(textarea()).toBeNull();
    expect(display()?.textContent?.trim()).toBe('No note for this recipe yet.');
  });

  it('should toast success and close only when the store confirms the save', () => {
    const { button, typeDraft, closeSpy, saveSpy, toastSuccessSpy, toastErrorSpy } = setup(null);

    typeDraft('Two minutes less in the oven');
    button('cooking-notes-save-button')?.click();

    expect(saveSpy).toHaveBeenCalledWith('Two minutes less in the oven');
    expect(toastSuccessSpy).toHaveBeenCalledWith('Note saved');
    expect(toastErrorSpy).not.toHaveBeenCalled();
    expect(closeSpy).toHaveBeenCalledWith(true);
  });

  it('should toast the failure and keep the dialog open when the save fails', () => {
    const { button, typeDraft, closeSpy, toastSuccessSpy, toastErrorSpy } = setup(null, of(false));

    typeDraft('Two minutes less in the oven');
    button('cooking-notes-save-button')?.click();

    expect(toastErrorSpy).toHaveBeenCalledWith('Could not save the note.');
    expect(toastSuccessSpy).not.toHaveBeenCalled();
    expect(closeSpy).not.toHaveBeenCalled();
  });
});
