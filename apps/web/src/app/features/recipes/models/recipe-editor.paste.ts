import type { IngredientUnit } from '@kajet/shared-contracts';

import { createDefaultIngredientRow } from './recipe-editor.form';
import type { RecipeIngredientFormRow } from './recipe-editor.types';

const UNIT_ALIAS_MAP: ReadonlyMap<string, IngredientUnit> = new Map([
  ['g', 'g'],
  ['gr', 'g'],
  ['gram', 'g'],
  ['grams', 'g'],
  ['gramów', 'g'],
  ['ml', 'ml'],
  ['milliliter', 'ml'],
  ['milliliters', 'ml'],
  ['pcs', 'pcs'],
  ['pc', 'pcs'],
  ['piece', 'pcs'],
  ['pieces', 'pcs'],
  ['szt', 'pcs'],
  ['szt.', 'pcs'],
  ['sztuk', 'pcs'],
  ['sztuka', 'pcs'],
  ['sztuki', 'pcs'],
  ['tbsp', 'tbsp'],
  ['tbs', 'tbsp'],
  ['tablespoon', 'tbsp'],
  ['tablespoons', 'tbsp'],
  ['łyżka', 'tbsp'],
  ['łyżki', 'tbsp'],
  ['łyżek', 'tbsp'],
  ['tsp', 'tsp'],
  ['teaspoon', 'tsp'],
  ['teaspoons', 'tsp'],
  ['łyżeczka', 'tsp'],
  ['łyżeczki', 'tsp'],
  ['łyżeczek', 'tsp'],
  ['pinch', 'pinch'],
  ['pinches', 'pinch'],
  ['szczypta', 'pinch'],
  ['szczypty', 'pinch'],
  ['szczypt', 'pinch'],
]);

const LEADING_QTY_RE = /^(\d+(?:[.,]\d+)?)\s*(?:([a-zA-ZąćęłńóśźżĄĆĘŁŃÓŚŹŻ.]+)\s+)?(.+)$/;
const TRAILING_QTY_RE = /^(.+?)\s*[-–:]?\s*(\d+(?:[.,]\d+)?)\s*([a-zA-ZąćęłńóśźżĄĆĘŁŃÓŚŹŻ.]+)?$/;

function resolveUnit(rawToken: string | undefined): { unit: IngredientUnit; matched: boolean } {
  if (!rawToken) return { unit: 'pcs', matched: false };
  const mapped = UNIT_ALIAS_MAP.get(rawToken.toLowerCase());
  return mapped ? { unit: mapped, matched: true } : { unit: 'pcs', matched: false };
}

function buildParsedRow(name: string, qtyToken: string, unit: IngredientUnit): RecipeIngredientFormRow | null {
  const qty = Number(qtyToken.replace(',', '.'));
  const trimmedName = name.trim();
  if (!Number.isFinite(qty) || qty <= 0 || trimmedName.length === 0) return null;

  return {
    ...createDefaultIngredientRow(),
    customName: trimmedName.slice(0, 160),
    quantity: qty,
    unit,
  };
}

function parseStructuredLine(cleaned: string): RecipeIngredientFormRow | null {
  const leading = LEADING_QTY_RE.exec(cleaned);
  if (leading) {
    const maybeUnit = resolveUnit(leading[2]);
    const name = maybeUnit.matched ? leading[3] : [leading[2], leading[3]].filter(Boolean).join(' ');
    const row = buildParsedRow(name, leading[1], maybeUnit.unit);
    if (row) return row;
  }

  const trailing = TRAILING_QTY_RE.exec(cleaned);
  if (trailing) {
    const maybeUnit = resolveUnit(trailing[3]);
    return buildParsedRow(trailing[1], trailing[2], maybeUnit.unit);
  }

  return null;
}

/**
 * Parses multi-line pasted ingredient text into structured `RecipeIngredientFormRow` items.
 * Supports forms like `400 g Tomatoes`, `2 pcs Eggs`, `Olive oil 10 ml`, or plain `Fresh basil`.
 */
export function parseIngredientLines(rawText: string): RecipeIngredientFormRow[] {
  const rows: RecipeIngredientFormRow[] = [];

  for (const rawLine of rawText.split(/\r?\n/)) {
    const cleaned = rawLine.replace(/^[\s\-*•]+/, '').trim();
    if (!cleaned) continue;

    rows.push(
      parseStructuredLine(cleaned) ?? {
        ...createDefaultIngredientRow(),
        customName: cleaned.slice(0, 160),
        quantity: 1,
        unit: 'pcs',
      }
    );
  }

  return rows;
}
