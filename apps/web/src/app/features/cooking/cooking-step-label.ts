/** The slice of a recipe step a display label needs. */
interface LabelableStep {
  readonly id: string;
  readonly label?: string;
}

/**
 * The step's label only when it adds information beyond its position: an empty label, or one
 * repeating the default "Step N" / "Krok N" name (either language, regardless of the UI
 * language), is redundant — the surrounding counter or number badge already carries the number.
 * Returns `''` for the redundant case so callers can omit the label entirely.
 */
export function distinctStepLabel(label: string | undefined, stepNumber: number): string {
  const trimmed = label?.trim() ?? '';
  if (!trimmed) return '';
  const defaultPattern = new RegExp(`^(step|krok)\\s*${stepNumber}$`, 'i');
  return defaultPattern.test(trimmed) ? '' : trimmed;
}

/**
 * `distinctStepLabel` resolved through a steps list: the step's own label deduped against its
 * 1-based position. A vanished `stepId` yields `''` like any empty label.
 */
export function distinctStepLabelFor(steps: readonly LabelableStep[], stepId: string): string {
  const index = steps.findIndex(step => step.id === stepId);
  return distinctStepLabel(index >= 0 ? steps[index]?.label : undefined, Math.max(index + 1, 1));
}

/**
 * Resolves a step's display label: its distinct label when informative, otherwise the translated
 * "Step N" fallback. The fallback number is clamped to at least 1, so a vanished `stepId`
 * (one whose step was removed from the recipe) can never render as "Step 0".
 */
export function resolveStepDisplayLabel(
  steps: readonly LabelableStep[],
  stepId: string,
  translateFallback: (stepNumber: number) => string
): string {
  const index = steps.findIndex(step => step.id === stepId);
  const stepNumber = Math.max(index + 1, 1);
  return distinctStepLabel(index >= 0 ? steps[index]?.label : undefined, stepNumber) || translateFallback(stepNumber);
}
