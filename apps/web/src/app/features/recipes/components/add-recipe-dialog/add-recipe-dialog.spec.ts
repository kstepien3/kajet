import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ZEN_DIALOG_REF, type ZenDialogRef } from '@ui/dialog';
import { vi } from 'vitest';

import { AddRecipeDialog } from './add-recipe-dialog';

describe('AddRecipeDialog', () => {
  async function setup() {
    const closeSpy = vi.fn();
    const mockDialogRef: Pick<ZenDialogRef<void>, 'close'> = {
      close: closeSpy,
    };

    await TestBed.configureTestingModule({
      imports: [AddRecipeDialog],
      providers: [provideRouter([]), { provide: ZEN_DIALOG_REF, useValue: mockDialogRef }],
    }).compileComponents();

    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const fixture = TestBed.createComponent(AddRecipeDialog);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement, closeSpy, navigateSpy };
  }

  it('should keep AI import tabs disabled and enable the Manual tab', async () => {
    const { el } = await setup();

    const linkTab = el.querySelector<HTMLButtonElement>('[data-testid="add-recipe-tab-link"]');
    const pdfTab = el.querySelector<HTMLButtonElement>('[data-testid="add-recipe-tab-pdf"]');
    const photoTab = el.querySelector<HTMLButtonElement>('[data-testid="add-recipe-tab-photo"]');
    const manualTab = el.querySelector<HTMLButtonElement>('[data-testid="add-recipe-tab-manual"]');

    expect(linkTab?.disabled).toBe(true);
    expect(pdfTab?.disabled).toBe(true);
    expect(photoTab?.disabled).toBe(true);
    expect(manualTab?.disabled).toBe(false);

    const notice = el.querySelector('[data-testid="add-recipe-dialog-placeholder"]');
    expect(notice?.textContent).toContain('New Recipe');
  });

  it('should close the dialog and navigate to /recipes/new when Manual tab is clicked', async () => {
    const { fixture, el, closeSpy, navigateSpy } = await setup();

    el.querySelector<HTMLButtonElement>('[data-testid="add-recipe-tab-manual"]')?.click();
    await fixture.whenStable();

    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(navigateSpy).toHaveBeenCalledWith(['/recipes', 'new']);
  });

  it('should mark only the active Manual tab as selected', async () => {
    const { el } = await setup();

    const selectedTabIds = ['link', 'pdf', 'photo', 'manual'].filter(
      id => el.querySelector(`[data-testid="add-recipe-tab-${id}"]`)?.getAttribute('aria-selected') === 'true'
    );

    expect(selectedTabIds).toEqual(['manual']);
    expect(el.querySelector('[data-testid="add-recipe-tab-manual"]')?.classList.contains('is-active')).toBe(true);
    expect(el.querySelector('[data-testid="add-recipe-tab-link"]')?.classList.contains('is-active')).toBe(false);
  });
});
