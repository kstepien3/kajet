import type { IngredientUnit } from './types.js';

export interface StepMentionIngredientInput {
  readonly id: string;
  readonly name: string;
  readonly unit: IngredientUnit;
  readonly unitLabel?: string;
}

export type StepInstructionSegment =
  | { readonly kind: 'text'; readonly text: string }
  | {
      readonly kind: 'mention';
      readonly ingredientId: string;
      readonly name: string;
      readonly rawQuantity: number | null;
      readonly scaledQuantity: number | null;
      readonly unit: IngredientUnit | null;
      readonly text: string;
      readonly resolved: boolean;
    };

export const STEP_MENTION_TOKEN_PATTERN = /@\{ing:([^{}|]+?)(?:\|([0-9]+(?:\.[0-9]+)?))?\}/g;

const FINE_STEP_UNITS = new Set<IngredientUnit>(['pcs', 'tbsp', 'tsp', 'pinch']);

export function roundStepMentionQuantity(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatStepMentionQuantity(value: number): string {
  return String(roundStepMentionQuantity(value));
}

export function formatStepMentionDisplayText(name: string, quantity: number | null, unitLabel?: string): string {
  if (quantity === null) return name;
  const qtyText = formatStepMentionQuantity(quantity);
  return unitLabel ? `${qtyText} ${unitLabel} ${name}` : `${qtyText} ${name}`;
}

export function formatStepMentionToken(ingredientId: string, quantity?: number | null): string {
  if (quantity !== undefined && quantity !== null && Number.isFinite(quantity) && quantity > 0) {
    return `@{ing:${ingredientId}|${formatStepMentionQuantity(quantity)}}`;
  }
  return `@{ing:${ingredientId}}`;
}

export function getStepAmountIncrement(unit: IngredientUnit): number {
  return FINE_STEP_UNITS.has(unit) ? 0.5 : 10;
}

export function extractMentionedIngredientIds(instruction: string): string[] {
  const ids: string[] = [];
  const seen = new Set<string>();
  STEP_MENTION_TOKEN_PATTERN.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = STEP_MENTION_TOKEN_PATTERN.exec(instruction)) !== null) {
    const id = match[1]?.trim();
    if (id && !seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  }
  return ids;
}

export function parseStepInstructionSegments(
  instruction: string,
  ingredients: readonly StepMentionIngredientInput[],
  scaleFactor = 1,
  fallbackIngredientName = 'Ingredient'
): StepInstructionSegment[] {
  if (!instruction) return [];

  const byId = new Map(ingredients.map(ing => [ing.id, ing]));
  const safeScale = Number.isFinite(scaleFactor) && scaleFactor > 0 ? scaleFactor : 1;
  const segments: StepInstructionSegment[] = [];
  let lastIndex = 0;
  STEP_MENTION_TOKEN_PATTERN.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = STEP_MENTION_TOKEN_PATTERN.exec(instruction)) !== null) {
    const [fullMatch, rawId, rawQtyStr] = match;
    if (match.index > lastIndex) {
      segments.push({ kind: 'text', text: instruction.slice(lastIndex, match.index) });
    }

    const id = rawId.trim();
    const parsedQty = rawQtyStr ? Number(rawQtyStr) : null;
    const rawQuantity = parsedQty !== null && Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : null;
    const scaledQuantity = rawQuantity !== null ? rawQuantity * safeScale : null;
    const ingredient = byId.get(id);
    const name = ingredient?.name ?? fallbackIngredientName;
    const unitLabel = ingredient ? (ingredient.unitLabel ?? ingredient.unit) : undefined;

    segments.push({
      kind: 'mention',
      ingredientId: id,
      name,
      rawQuantity,
      scaledQuantity,
      unit: ingredient?.unit ?? null,
      text: formatStepMentionDisplayText(name, scaledQuantity, unitLabel),
      resolved: ingredient !== undefined,
    });

    lastIndex = match.index + fullMatch.length;
  }

  if (lastIndex < instruction.length) {
    segments.push({ kind: 'text', text: instruction.slice(lastIndex) });
  }

  return segments;
}

export function stripDeletedIngredientMentions(
  instruction: string,
  deletedIngredientId: string,
  fallbackName: string,
  unitLabel?: string
): string {
  STEP_MENTION_TOKEN_PATTERN.lastIndex = 0;
  return instruction.replace(STEP_MENTION_TOKEN_PATTERN, (full, rawId: string, rawQtyStr?: string) => {
    if (rawId.trim() !== deletedIngredientId) return full;
    const parsedQty = rawQtyStr ? Number(rawQtyStr) : null;
    const rawQuantity = parsedQty !== null && Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : null;
    return formatStepMentionDisplayText(fallbackName, rawQuantity, unitLabel);
  });
}
