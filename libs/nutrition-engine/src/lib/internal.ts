import type { UnitConversionTable } from './types.js';

/** Shared numeric helpers for the engine's scaling and macro math. */

export function roundTo(value: number, decimals = 1): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function resolvePiecesPerPortion(conversions: UnitConversionTable): number | null {
  if (conversions.piecesPerPortion && conversions.piecesPerPortion > 0) {
    return conversions.piecesPerPortion;
  }
  if (
    conversions.gramsPerPiece &&
    conversions.gramsPerPiece > 0 &&
    conversions.gramsPerPortion &&
    conversions.gramsPerPortion > 0
  ) {
    return conversions.gramsPerPortion / conversions.gramsPerPiece;
  }
  return null;
}
