import { TestBed } from '@angular/core/testing';

import type { SheetStepView } from '../../views/cooking-mode/cooking-mode.types';
import { AllStepsDrawer } from './all-steps-drawer';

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

describe('AllStepsDrawer', () => {
  async function setup(steps: readonly SheetStepView[] = [sheetStep()]) {
    await TestBed.configureTestingModule({
      imports: [AllStepsDrawer],
    }).compileComponents();

    const fixture = TestBed.createComponent(AllStepsDrawer);
    fixture.componentRef.setInput('steps', steps);
    await fixture.whenStable();

    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('should mark done steps with data-state="done" and leave the rest unmarked', async () => {
    const { el } = await setup([sheetStep({ isDone: true }), sheetStep({ id: 'step-2', number: 2, label: 'Serve' })]);

    const rows = el.querySelectorAll('[data-testid="cooking-sheet-step"]');
    expect(rows).toHaveLength(2);
    expect(rows[0]?.getAttribute('data-state')).toBe('done');
    expect(rows[1]?.hasAttribute('data-state')).toBe(false);
  });

  it('should keep the done styling class alongside the data-state marker', async () => {
    const { el } = await setup([sheetStep({ isDone: true })]);

    const row = el.querySelector('[data-testid="cooking-sheet-step"]');
    expect(row?.getAttribute('data-state')).toBe('done');
    expect(row?.classList.contains('cooking-sheet-step-done')).toBe(true);
  });

  it('should hide the label text when the step carries no distinct label', async () => {
    const { el } = await setup([sheetStep({ label: '' }), sheetStep({ id: 'step-2', number: 2, label: 'Serve' })]);

    const rows = el.querySelectorAll('[data-testid="cooking-sheet-step"]');
    // The number badge carries the step; only a distinct label renders as text.
    expect(rows[0]?.querySelector('.sheet-step-label')).toBeNull();
    expect(rows[0]?.querySelector('.sheet-step-number')?.textContent?.trim()).toBe('1');
    expect(rows[1]?.querySelector('.sheet-step-label')?.textContent?.trim()).toBe('Serve');
  });
});
