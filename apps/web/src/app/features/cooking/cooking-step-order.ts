/**
 * The ordering key for a step: its index among `steps`, or `Number.MAX_SAFE_INTEGER` once the
 * step has vanished from the recipe — a vanished timer sorts last, never jumps ahead of a real step.
 */
export function stepOrderIndex(steps: readonly { readonly id: string }[], stepId: string): number {
  const index = steps.findIndex(step => step.id === stepId);
  return index < 0 ? Number.MAX_SAFE_INTEGER : index;
}
