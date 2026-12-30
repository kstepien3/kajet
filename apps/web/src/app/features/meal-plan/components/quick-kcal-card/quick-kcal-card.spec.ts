import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';

import type { MealPlanEntryResponse } from '@kajet/shared-contracts';

import { QuickKcalEditDialogService } from '../../services/quick-kcal-edit-dialog.service';
import { MealPlanStore } from '../../store/meal-plan.store';
import { createMockMealPlanEntry } from '../../testing/mock-meal-plan-entry';
import { QuickKcalCard } from './quick-kcal-card';

function createQuickEntry(overrides: Partial<MealPlanEntryResponse> = {}): MealPlanEntryResponse {
  return createMockMealPlanEntry({
    recipeId: null,
    entryKind: 'quick',
    slot: 'snack_other',
    customLabel: 'Protein bar',
    quickMacros: { kcal: 210, proteinG: 20, carbsG: 18, fatG: 7 },
    computedMacros: { kcal: 210, proteinG: 20, carbsG: 18, fatG: 7 },
    ...overrides,
  });
}

describe('QuickKcalCard', () => {
  const openEditSpy = vi.fn();

  async function setup(isMacroMode: boolean, entryOverrides: Partial<MealPlanEntryResponse> = {}) {
    await TestBed.configureTestingModule({
      imports: [QuickKcalCard],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: QuickKcalEditDialogService, useValue: { openEdit: openEditSpy } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(QuickKcalCard);
    fixture.componentRef.setInput('entry', createQuickEntry(entryOverrides));
    fixture.componentRef.setInput('isMacroMode', isMacroMode);
    fixture.detectChanges();
    await fixture.whenStable();

    return {
      fixture,
      el: fixture.nativeElement as HTMLElement,
      store: TestBed.inject(MealPlanStore),
      httpTesting: TestBed.inject(HttpTestingController),
    };
  }

  afterEach(() => {
    openEditSpy.mockClear();
    TestBed.resetTestingModule();
  });

  it('should render title, macros, and Edit/Remove actions in Macro Mode', async () => {
    const { el } = await setup(true);

    expect(el.querySelector('[data-testid="quick-kcal-card"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="quick-kcal-title"]')?.textContent?.trim()).toBe('Protein bar');
    expect(el.querySelector('[data-testid="macro-pill"]')?.textContent).toContain('210 kcal');
    expect(el.querySelector('[data-testid="quick-kcal-edit"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="quick-kcal-remove"]')).not.toBeNull();
    // Quick cards never offer Cooking or the Eating Out toggle.
    expect(el.querySelector('[data-testid="meal-card-cook"]')).toBeNull();
    expect(el.querySelector('[data-testid="meal-more-menu"]')).toBeNull();
  });

  it('should render nothing at all in Simple Mode', async () => {
    const { el } = await setup(false);

    expect(el.querySelector('[data-testid="quick-kcal-card"]')).toBeNull();
    expect(el.textContent?.trim()).toBe('');
  });

  it('should open the edit dialog from the Edit action', async () => {
    const { el } = await setup(true);
    const entry = createQuickEntry();

    el.querySelector<HTMLButtonElement>('[data-testid="quick-kcal-edit"]')?.click();

    expect(openEditSpy).toHaveBeenCalled();
    const passed = openEditSpy.mock.calls[0]?.[0] as MealPlanEntryResponse;
    expect(passed.id).toBe(entry.id);
  });

  it('should remove the entry from the plan via the store', async () => {
    const { el, store, httpTesting } = await setup(true);
    const entry = createQuickEntry();
    const removeSpy = vi.spyOn(store, 'removeEntry');

    store.loadWeek('2026-12-14');
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/meal-plans').flush([entry]);

    el.querySelector<HTMLButtonElement>('[data-testid="quick-kcal-remove"]')?.click();
    expect(removeSpy).toHaveBeenCalledWith(entry.id);

    httpTesting.expectOne(`/api/meal-plans/${entry.id}`).flush(null, { status: 204, statusText: 'No Content' });
    httpTesting.verify();
  });
});
