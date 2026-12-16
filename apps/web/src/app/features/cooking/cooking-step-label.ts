/** The slice of a recipe step a display label needs. */
interface LabelableStep {
  readonly id: string;
  readonly label?: string;
}

/**
 * Resolves a step's display label: its own label when present, otherwise the "Step N" fallback.
 * The fallback number is clamped to at least 1, so a vanished `stepId` (one whose step was
 * removed from the recipe) can never render as "Step 0".
 */
export function stepLabelOrFallback(
  steps: readonly LabelableStep[],
  stepId: string,
  translateFallback: (stepNumber: number) => string
): string {
  const index = steps.findIndex(step => step.id === stepId);
  const step = index >= 0 ? steps[index] : undefined;
  return step?.label ?? translateFallback(Math.max(index + 1, 1));
}
