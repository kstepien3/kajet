import type { IngredientUnit } from '@kajet/shared-contracts';

/**
 * Unit tokens recognized in pasted ingredient text, across every supported locale.
 *
 * Pasted text may be written in any language regardless of the UI language
 * (e.g. `łyżka` in an English UI), so these are locale-agnostic lookup data —
 * not translations. When a new language is added, extend this single map.
 */
export const INGREDIENT_UNIT_ALIASES: Readonly<Record<string, IngredientUnit | undefined>> = {
  g: 'g',
  gr: 'g',
  gram: 'g',
  grams: 'g',
  gramów: 'g',
  ml: 'ml',
  milliliter: 'ml',
  milliliters: 'ml',
  pcs: 'pcs',
  pc: 'pcs',
  piece: 'pcs',
  pieces: 'pcs',
  szt: 'pcs',
  'szt.': 'pcs',
  sztuk: 'pcs',
  sztuka: 'pcs',
  sztuki: 'pcs',
  tbsp: 'tbsp',
  tbs: 'tbsp',
  tablespoon: 'tbsp',
  tablespoons: 'tbsp',
  łyżka: 'tbsp',
  łyżki: 'tbsp',
  łyżek: 'tbsp',
  tsp: 'tsp',
  teaspoon: 'tsp',
  teaspoons: 'tsp',
  łyżeczka: 'tsp',
  łyżeczki: 'tsp',
  łyżeczek: 'tsp',
  pinch: 'pinch',
  pinches: 'pinch',
  szczypta: 'pinch',
  szczypty: 'pinch',
  szczypt: 'pinch',
};
