import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';

import { ZEN_DIALOG_REF, type ZenDialogRef } from '@ui/dialog';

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

    const tabs = Array.from(el.querySelectorAll<HTMLElement>('[role="tab"]'));
    const selectedTabs = tabs.filter(tab => tab.getAttribute('aria-selected') === 'true');
    const activeTab = tabs.find(tab => tab.classList.contains('is-active'));

    expect(selectedTabs).toHaveLength(1);
    expect(selectedTabs[0]).toBe(activeTab);
    expect(selectedTabs[0]?.getAttribute('data-testid')).toBe('add-recipe-tab-manual');
  });
});
