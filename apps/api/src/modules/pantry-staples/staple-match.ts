/** Identity fields shared by Pantry Staples and the Shopping List rows matched against them. */
export interface PantryStapleIdentity {
  productId?: string | null;
  name: string;
}

/**
 * The shared Pantry Staple identity rule: the same Product, or the same trimmed lowercase name.
 * Mirrors the nutrition engine's pure pantry exclusion (which cannot import this helper), so list
 * reads, re-adds, check transitions and recipe seeding agree on which rows denote one ingredient.
 */
export function stapleIdentitiesMatch(a: PantryStapleIdentity, b: PantryStapleIdentity): boolean {
  if (a.productId && a.productId === b.productId) return true;
  return a.name.trim().toLowerCase() === b.name.trim().toLowerCase();
}
