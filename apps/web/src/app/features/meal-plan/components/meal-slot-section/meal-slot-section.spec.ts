import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { MealSlot } from '@kajet/shared-contracts';
import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';

import { AuthStore, createMockUserProfile } from '@/core';

import { SwapAndSuggestDialogService } from '../../services/swap-and-suggest-dialog.service';
import { createMockMealPlanEntry } from '../../testing/mock-meal-plan-entry';
import { MealSlotSection } from './meal-slot-section';

describe('MealSlotSection', () => {
  async function setup(
    slot: MealSlot = 'breakfast',
    isMacroMode = false,
    entries: readonly ReturnType<typeof createMockMealPlanEntry>[] = []
  ) {
    const openSlotSuggestions = vi.fn();

    await TestBed.configureTestingModule({
      imports: [MealSlotSection],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: SwapAndSuggestDialogService, useValue: { openSlotSuggestions } },
      ],
    }).compileComponents();

    const authStore = TestBed.inject(AuthStore);
    const httpTesting = TestBed.inject(HttpTestingController);
    const hydratePromise = firstValueFrom(authStore.hydrateSession());
    httpTesting.expectOne('/api/auth/me').flush(createMockUserProfile());
    await hydratePromise;

    const fixture = TestBed.createComponent(MealSlotSection);
    fixture.componentRef.setInput('slot', slot);
    fixture.componentRef.setInput('planDate', '2026-12-14');
    fixture.componentRef.setInput('entries', entries);
    fixture.componentRef.setInput('isMacroMode', isMacroMode);
    fixture.detectChanges();
    await fixture.whenStable();

    return { fixture, el: fixture.nativeElement as HTMLElement, openSlotSuggestions };
  }

  it('should render a Suggest button on empty slots in Simple Mode', async () => {
    const { el } = await setup('breakfast', false, []);

    expect(el.querySelector('[data-testid="slot-empty"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="slot-empty-suggest"]')).not.toBeNull();
  });

  it('should render a Suggest button on empty slots in Macro Mode', async () => {
    const { el } = await setup('breakfast', true, []);

    expect(el.querySelector('[data-testid="slot-empty-suggest"]')).not.toBeNull();
  });

  it('should open the slot suggestion dialog for the section plan date and slot', async () => {
    const { el, fixture, openSlotSuggestions } = await setup('supper', true, []);

    el.querySelector<HTMLButtonElement>('[data-testid="slot-empty-suggest"]')?.click();
    await fixture.whenStable();

    expect(openSlotSuggestions).toHaveBeenCalledWith('2026-12-14', 'supper');
  });

  it('should not render a Suggest button on filled slots', async () => {
    const { el } = await setup('lunch_dinner', true, [createMockMealPlanEntry({ slot: 'lunch_dinner' })]);

    expect(el.querySelector('[data-testid="slot-empty-suggest"]')).toBeNull();
    expect(el.querySelector('[data-testid="meal-card"]')).not.toBeNull();
  });
});
