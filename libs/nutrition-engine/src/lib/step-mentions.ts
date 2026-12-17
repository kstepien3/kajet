import type { IngredientUnit } from './types.js';

export interface StepMentionIngredientInput {
  readonly id: string;
  readonly name: string;
  readonly unit: IngredientUnit;
  readonly unitLabel?: string;
}

export type StepTextSegment =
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

const STEP_MENTION_TOKEN_PATTERN = /@\{ing:([^{}|]+?)(?:\|([0-9]+(?:\.[0-9]+)?))?\}/g;

const FINE_STEP_UNITS = new Set<IngredientUnit>(['pcs', 'tbsp', 'tsp', 'pinch']);

export function roundStepMentionQuantity(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatStepMentionQuantity(value: number): string {
  return String(roundStepMentionQuantity(value));
}

/** Normalizes a raw token quantity to a positive finite number, or null when unusable. */
export function parseMentionQuantity(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const parsed = typeof raw === 'number' ? raw : Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function formatStepMentionDisplayText(name: string, quantity: number | null, unitLabel?: string): string {
  if (quantity === null) return name;
  const qtyText = formatStepMentionQuantity(quantity);
  return unitLabel ? `${qtyText} ${unitLabel} ${name}` : `${qtyText} ${name}`;
}

export function formatStepMentionToken(ingredientId: string, quantity?: number | null): string {
  const validQty = parseMentionQuantity(quantity);
  if (validQty !== null) {
    return `@{ing:${ingredientId}|${formatStepMentionQuantity(validQty)}}`;
  }
  return `@{ing:${ingredientId}}`;
}

export function getStepAmountIncrement(unit: IngredientUnit): number {
  return FINE_STEP_UNITS.has(unit) ? 0.5 : 10;
}

export function extractMentionedIngredientIds(stepText: string): string[] {
  const ids: string[] = [];
  const seen = new Set<string>();

  for (const match of stepText.matchAll(STEP_MENTION_TOKEN_PATTERN)) {
    const id = match[1]?.trim();
    if (id && !seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  }
  return ids;
}

/** Sums all quantity-bearing `@{ing:id|qty}` token amounts per ingredient id within a step text. */
export function sumMentionedQuantities(stepText: string): Map<string, number> {
  const sums = new Map<string, number>();
  if (!stepText) return sums;

  for (const match of stepText.matchAll(STEP_MENTION_TOKEN_PATTERN)) {
    const id = match[1]?.trim();
    const quantity = parseMentionQuantity(match[2]);
    if (!id || quantity === null) continue;
    sums.set(id, (sums.get(id) ?? 0) + quantity);
  }

  return sums;
}

export function parseStepTextSegments(
  stepText: string,
  ingredients: readonly StepMentionIngredientInput[],
  scaleFactor = 1,
  fallbackIngredientName = 'Ingredient'
): StepTextSegment[] {
  if (!stepText) return [];

  const byId = new Map(ingredients.map(ing => [ing.id, ing]));
  const safeScale = Number.isFinite(scaleFactor) && scaleFactor > 0 ? scaleFactor : 1;
  const segments: StepTextSegment[] = [];
  let lastIndex = 0;

  for (const match of stepText.matchAll(STEP_MENTION_TOKEN_PATTERN)) {
    const [fullMatch, rawId, rawQtyStr] = match;
    if (match.index > lastIndex) {
      segments.push({ kind: 'text', text: stepText.slice(lastIndex, match.index) });
    }

    const id = rawId.trim();
    const rawQuantity = parseMentionQuantity(rawQtyStr);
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

  if (lastIndex < stepText.length) {
    segments.push({ kind: 'text', text: stepText.slice(lastIndex) });
  }

  return segments;
}

export function stripDeletedIngredientMentions(
  stepText: string,
  deletedIngredientId: string,
  fallbackName: string,
  unitLabel?: string
): string {
  return stepText.replace(STEP_MENTION_TOKEN_PATTERN, (full, rawId: string, rawQtyStr?: string) => {
    if (rawId.trim() !== deletedIngredientId) return full;
    return formatStepMentionDisplayText(fallbackName, parseMentionQuantity(rawQtyStr), unitLabel);
  });
}
