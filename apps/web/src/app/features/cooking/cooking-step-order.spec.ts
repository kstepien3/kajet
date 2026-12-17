import { stepOrderIndex } from './cooking-step-order';

const STEPS = [{ id: 'step-1' }, { id: 'step-2' }, { id: 'step-3' }];

describe('stepOrderIndex', () => {
  it('should return the step position among the steps', () => {
    expect(stepOrderIndex(STEPS, 'step-1')).toBe(0);
    expect(stepOrderIndex(STEPS, 'step-2')).toBe(1);
    expect(stepOrderIndex(STEPS, 'step-3')).toBe(2);
  });

  it('should sort a step that vanished from the recipe last', () => {
    expect(stepOrderIndex(STEPS, 'ghost-step')).toBe(Number.MAX_SAFE_INTEGER);
  });
});
