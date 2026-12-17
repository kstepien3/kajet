import { distinctStepLabel } from './cooking-step-label';

describe('distinctStepLabel', () => {
  it('should return the trimmed label when it adds information beyond the step number', () => {
    expect(distinctStepLabel('Simmer sauce', 1)).toBe('Simmer sauce');
    expect(distinctStepLabel('  Set eggs  ', 2)).toBe('Set eggs');
  });

  it('should drop an empty, blank, or missing label', () => {
    expect(distinctStepLabel('', 1)).toBe('');
    expect(distinctStepLabel('   ', 1)).toBe('');
    expect(distinctStepLabel(undefined, 1)).toBe('');
  });

  it('should drop a label that repeats the default English "Step N" name', () => {
    expect(distinctStepLabel('Step 2', 2)).toBe('');
    expect(distinctStepLabel('Step 12', 12)).toBe('');
  });

  it('should drop a label that repeats the default Polish "Krok N" name regardless of UI language', () => {
    expect(distinctStepLabel('Krok 2', 2)).toBe('');
    expect(distinctStepLabel('Krok 12', 12)).toBe('');
  });

  it('should match the default name case-insensitively in both languages', () => {
    expect(distinctStepLabel('STEP 2', 2)).toBe('');
    expect(distinctStepLabel('step 2', 2)).toBe('');
    expect(distinctStepLabel('KROK 2', 2)).toBe('');
    expect(distinctStepLabel('krok 2', 2)).toBe('');
  });

  it('should keep a label naming a different step number', () => {
    expect(distinctStepLabel('Step 3', 2)).toBe('Step 3');
    expect(distinctStepLabel('Krok 3', 2)).toBe('Krok 3');
  });

  it('should keep near-miss labels that merely start with the default name', () => {
    expect(distinctStepLabel('Step 2x', 2)).toBe('Step 2x');
    expect(distinctStepLabel('Krok 20', 2)).toBe('Krok 20');
    expect(distinctStepLabel('Step 2 of the way', 2)).toBe('Step 2 of the way');
  });
});
