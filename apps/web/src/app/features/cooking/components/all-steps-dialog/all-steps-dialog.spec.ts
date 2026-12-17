import { TestBed } from '@angular/core/testing';
import { ZEN_DIALOG_DATA } from '@ui/dialog';

import type { SheetStepView } from '../../views/cooking-mode/cooking-mode.types';
import { AllStepsDialog } from './all-steps-dialog';

function sheetStep(overrides: Partial<SheetStepView> = {}): SheetStepView {
  return {
    id: 'step-1',
    number: 1,
    label: 'Simmer sauce',
    timerMinutes: null,
    isDone: false,
    segments: [{ kind: 'text', text: 'Simmer the sauce until thick.' }],
    ...overrides,
  };
}

describe('AllStepsDialog', () => {
  async function setup(steps: readonly SheetStepView[], currentStepId: string | null = null) {
    await TestBed.configureTestingModule({
      imports: [AllStepsDialog],
      providers: [{ provide: ZEN_DIALOG_DATA, useValue: { steps, currentStepId } }],
    }).compileComponents();

    const fixture = TestBed.createComponent(AllStepsDialog);
    await fixture.whenStable();

    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('should mark done steps with data-state="done" and the current row with aria-current="step"', async () => {
    const { el } = await setup(
      [
        sheetStep({ isDone: true }),
        sheetStep({ id: 'step-2', number: 2, label: 'Set eggs' }),
        sheetStep({ id: 'step-3', number: 3, label: 'Serve' }),
      ],
      'step-2'
    );

    const rows = el.querySelectorAll('[data-testid="cooking-sheet-step"]');
    expect(rows).toHaveLength(3);
    expect(rows[0]?.getAttribute('data-state')).toBe('done');
    expect(rows[0]?.classList.contains('cooking-sheet-step-done')).toBe(true);
    expect(rows[0]?.hasAttribute('aria-current')).toBe(false);

    // The active step row is the only one carrying aria-current="step" + the current class.
    expect(rows[1]?.getAttribute('aria-current')).toBe('step');
    expect(rows[1]?.classList.contains('cooking-sheet-step-current')).toBe(true);
    expect(rows[2]?.hasAttribute('aria-current')).toBe(false);
    expect(rows[2]?.classList.contains('cooking-sheet-step-current')).toBe(false);
  });

  it('should render the Step N fallback title when the distinct label is empty or redundant', async () => {
    const { el } = await setup([
      sheetStep({ id: 'step-1', number: 1, label: '' }),
      // "Krok 2" at position 2 repeats the default name: distinctStepLabel drops it, the
      // fallback title keeps the row from starting with an orphaned timer pill.
      sheetStep({ id: 'step-2', number: 2, label: '' }),
      sheetStep({ id: 'step-3', number: 3, label: 'Season' }),
    ]);

    const labels = Array.from(el.querySelectorAll('.sheet-step-label')).map(node => node.textContent?.trim());
    expect(labels).toEqual(['Step 1', 'Step 2', 'Season']);
  });

  it('should format timer badges as hours from 60 minutes up and keep raw minutes below', async () => {
    const { el } = await setup([
      sheetStep({ id: 'step-1', number: 1, label: 'Marinade', timerMinutes: 1380 }),
      sheetStep({ id: 'step-2', number: 2, label: 'Braise', timerMinutes: 90 }),
      sheetStep({ id: 'step-3', number: 3, label: 'Simmer sauce', timerMinutes: 6 }),
    ]);

    const badges = Array.from(el.querySelectorAll('.sheet-step-timer')).map(node => node.textContent?.trim());
    // 1380 min reads "23 h", 90 min reads "1 h 30 min"; below an hour the raw-minute badge stays.
    expect(badges).toEqual(['23 h', '1 h 30 min', '6 min timer']);
  });
});
