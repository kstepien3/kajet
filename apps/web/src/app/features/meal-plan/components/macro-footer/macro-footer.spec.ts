import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { MealPlanEntryResponse } from '@kajet/shared-contracts';
import { vi } from 'vitest';

import { SwapAndSuggestDialogService } from '../../services/swap-and-suggest-dialog.service';
import { createMockCompoundEntry, createMockMealPlanEntry } from '../../testing/mock-meal-plan-entry';
import { MacroFooter } from './macro-footer';
import type { MacroFooterGoals } from './macro-footer.types';

const GOALS: MacroFooterGoals = { kcal: 1850, proteinG: 120, carbsG: 200, fatG: 65 };

function quickEntry(overrides: Partial<MealPlanEntryResponse> = {}): MealPlanEntryResponse {
  return createMockMealPlanEntry({
    recipeId: null,
    entryKind: 'quick',
    customLabel: 'Protein bar',
    quickMacros: { kcal: 210, proteinG: 20, carbsG: 18, fatG: 7 },
    computedMacros: { kcal: 210, proteinG: 20, carbsG: 18, fatG: 7 },
    ...overrides,
  });
}

describe('MacroFooter', () => {
  const openLighter = vi.fn();

  async function setup(
    goals: MacroFooterGoals | null = GOALS,
    entries: readonly MealPlanEntryResponse[] = [],
    options: { isMacroMode?: boolean; planDate?: string } = {}
  ) {
    openLighter.mockReset();
    await TestBed.configureTestingModule({
      imports: [MacroFooter],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: SwapAndSuggestDialogService, useValue: { openLighter } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(MacroFooter);
    fixture.componentRef.setInput('entries', entries);
    fixture.componentRef.setInput('goals', goals);
    fixture.componentRef.setInput('isMacroMode', options.isMacroMode ?? true);
    fixture.componentRef.setInput('planDate', options.planDate ?? '2026-12-14');
    fixture.detectChanges();
    await fixture.whenStable();

    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  function valueTexts(el: HTMLElement): string[] {
    return [...el.querySelectorAll('[data-testid="macro-footer-value"]')].map(node => node.textContent?.trim() ?? '');
  }

  it('should render four bars with Intl-formatted val/goal pairs', async () => {
    const { el } = await setup(GOALS, [
      quickEntry(),
      createMockMealPlanEntry({ computedMacros: { kcal: 390, proteinG: 22, carbsG: 26, fatG: 21 } }),
    ]);

    expect(el.querySelectorAll('[data-testid="macro-footer-bar"]')).toHaveLength(4);
    expect(valueTexts(el)).toEqual(['600/1,850', '42/120g', '28/65g', '44/200g']);
  });

  it('should mark the kcal value as over goal while the day exceeds it', async () => {
    const { el } = await setup(GOALS, [
      quickEntry({ computedMacros: { kcal: 2000, proteinG: 20, carbsG: 18, fatG: 7 } }),
    ]);

    expect(el.querySelector('[data-testid="macro-footer-value"]')?.classList.contains('is-over')).toBe(true);
  });

  it('should keep the kcal value calm while the day stays within goal', async () => {
    const { el } = await setup(GOALS, [quickEntry()]);

    expect(el.querySelector('[data-testid="macro-footer-value"]')?.classList.contains('is-over')).toBe(false);
  });

  it('should hide the missing-macros row when every meal has macros even with goals unset', async () => {
    const { el } = await setup(null, [quickEntry()]);

    expect(valueTexts(el)).toEqual(['210', '20g', '7g', '18g']);
    expect(el.querySelectorAll('.bar-track')).toHaveLength(0);
    expect(el.querySelector('[data-testid="macro-footer-macros-note"]')).toBeNull();
    expect(el.querySelector('[data-testid="macro-footer-meta"]')).toBeNull();
  });

  it('should show a progress track only on set goals and hide the note row when some goals are unset', async () => {
    const { el } = await setup({ kcal: 1850, proteinG: null, carbsG: null, fatG: null }, [quickEntry()]);

    expect(valueTexts(el)).toEqual(['210/1,850', '20g', '7g', '18g']);
    expect(el.querySelectorAll('.bar-track')).toHaveLength(1);
    expect(el.querySelector('[data-testid="macro-footer-macros-note"]')).toBeNull();
    expect(el.querySelector('[data-testid="macro-footer-meta"]')).toBeNull();
  });

  it('should surface a compact note and a check link when an active meal lacks macros', async () => {
    const { el } = await setup(GOALS, [
      quickEntry(),
      createMockMealPlanEntry({ id: '88888888-8888-4888-8888-888888888888', computedMacros: null }),
    ]);

    expect(el.querySelector('[data-testid="macro-footer-macros-note"]')).not.toBeNull();
    const link = el.querySelector<HTMLButtonElement>('[data-testid="macro-footer-meta"]');
    expect(link).not.toBeNull();
    expect(link?.textContent).toContain('Check');
  });

  it('should stay quiet about missing macros when only eating-out rows lack them', async () => {
    const { el } = await setup(GOALS, [
      quickEntry(),
      createMockMealPlanEntry({
        id: '88888888-8888-4888-8888-888888888888',
        computedMacros: null,
        eatingOut: true,
      }),
    ]);

    expect(el.querySelector('[data-testid="macro-footer-macros-note"]')).toBeNull();
  });

  it('should render zeros for an empty day', async () => {
    const { el } = await setup(GOALS, []);

    expect(valueTexts(el)).toEqual(['0/1,850', '0/120g', '0/65g', '0/200g']);
    expect(el.querySelector('[data-testid="macro-footer-macros-note"]')).toBeNull();
  });

  describe('over-limit lighter trigger', () => {
    const overGoalDay = (): readonly MealPlanEntryResponse[] => [
      createMockMealPlanEntry({
        id: 'aaaaaaa1-0000-4000-8000-000000000001',
        slot: 'breakfast',
        computedMacros: { kcal: 390, proteinG: 22, carbsG: 26, fatG: 21 },
      }),
      createMockMealPlanEntry({
        id: 'aaaaaaa1-0000-4000-8000-000000000002',
        slot: 'supper',
        computedMacros: { kcal: 900, proteinG: 40, carbsG: 80, fatG: 40 },
      }),
      quickEntry(),
      createMockCompoundEntry({ id: 'aaaaaaa1-0000-4000-8000-000000000003' }),
    ];

    const strip = (el: HTMLElement): HTMLElement | null =>
      el.querySelector('[data-testid="macro-footer-lighter-strip"]');

    it('should render the over-limit strip above the bars when over goal', async () => {
      const { el } = await setup(GOALS, overGoalDay());

      // 390 + 900 + 210 + 559 = 2,059 against a 1,850 goal → +209 over.
      expect(strip(el)?.textContent).toContain('+209 kcal over goal');
      expect(strip(el)?.textContent).toContain('Suggest lighter');
      // The strip sits above the bars in the stack.
      const footer = el.querySelector('[data-testid="macro-footer"]')!;
      const children = [...footer.children] as HTMLElement[];
      expect(children[0]?.getAttribute('data-testid')).toBe('macro-footer-lighter-strip');
    });

    it('should open the lighter dialog targeting the highest-kcal qualifying recipe entry', async () => {
      const { el, fixture } = await setup(GOALS, overGoalDay(), { planDate: '2026-12-14' });

      el.querySelector<HTMLButtonElement>('[data-testid="macro-footer-lighter-strip"]')?.click();
      await fixture.whenStable();

      expect(openLighter).toHaveBeenCalledWith('2026-12-14', 'aaaaaaa1-0000-4000-8000-000000000002');
    });

    it('should stay hidden in Simple Mode even when the day is over goal', async () => {
      const { el } = await setup(GOALS, overGoalDay(), { isMacroMode: false });

      expect(strip(el)).toBeNull();
    });

    it('should stay hidden while the day is within goal', async () => {
      const { el } = await setup(GOALS, [quickEntry()]);

      expect(strip(el)).toBeNull();
    });

    it('should stay hidden when the daily kcal goal is unset', async () => {
      const { el } = await setup({ kcal: null, proteinG: 120, carbsG: 200, fatG: 65 }, overGoalDay());

      expect(strip(el)).toBeNull();
    });

    it('should stay hidden when only Quick Kcal or Compound entries carry the day', async () => {
      const { el } = await setup(GOALS, [
        quickEntry({ computedMacros: { kcal: 2000, proteinG: 20, carbsG: 18, fatG: 7 } }),
        createMockCompoundEntry(),
      ]);

      expect(strip(el)).toBeNull();
    });

    it('should stay hidden when no active recipe entry carries macros', async () => {
      const { el } = await setup(GOALS, [
        quickEntry({ computedMacros: { kcal: 1500, proteinG: 20, carbsG: 18, fatG: 7 } }),
        createMockMealPlanEntry({ id: 'aaaaaaa1-0000-4000-8000-000000000004', eatingOut: true }),
        createMockMealPlanEntry({ id: 'aaaaaaa1-0000-4000-8000-000000000005', computedMacros: null }),
      ]);

      expect(strip(el)).toBeNull();
    });
  });
});
