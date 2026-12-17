import type { RecipeResponse } from '@kajet/shared-contracts';
import { catchError, map, type Observable, of, tap } from 'rxjs';

import type { RecipesApiService } from '@/features/recipes';

/**
 * Builds the store's `saveFamilyNote` action for its `withMethods` context: PATCHes the trimmed
 * note (`null` clears it) and swaps the updated recipe into state; resolves `false` when no
 * recipe is loaded or the PATCH fails, so the Notes dialog can stay open with the draft intact.
 */
export function createSaveFamilyNote(
  commit: (patch: { recipe: RecipeResponse }) => void,
  currentRecipe: () => RecipeResponse | null,
  recipesApi: Pick<RecipesApiService, 'update'>
): (note: string) => Observable<boolean> {
  return note => {
    const recipe = currentRecipe();
    if (!recipe) return of(false);

    const trimmed = note.trim();
    return recipesApi.update(recipe.id, { note: trimmed || null }).pipe(
      tap(updated => commit({ recipe: updated })),
      map(() => true),
      catchError(() => of(false))
    );
  };
}
