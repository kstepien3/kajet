import { macrosPer100gFromPortion } from '@kajet/nutrition-engine';
import {
  type CompoundMealComponent,
  type MacroProfile,
  type MealPlanEntryResponse,
  type ProductResponse,
  type RecipeResponse,
} from '@kajet/shared-contracts';
import { CompoundMealComponentSchema } from '@kajet/shared-contracts';
import { z } from 'zod';

import type {
  CompoundComponentFormRow,
  CompoundComponentSource,
  CompoundMealBuilderFormModel,
  CompoundMealBuilderOutput,
} from './compound-meal.types';

/** Matches `MealPlanEntryFieldsSchema.customLabel` max length. */
const CUSTOM_LABEL_MAX_LENGTH = 180;

const COMPONENT_LABEL_MAX_LENGTH = 160;

let fallbackIdCounter = 0;

function generateComponentRowId(): string {
  const uuid = globalThis.crypto?.randomUUID?.();
  if (uuid) return `comp-${uuid.slice(0, 8)}`;
  fallbackIdCounter += 1;
  return `comp-${Date.now()}-${fallbackIdCounter}`;
}

function roundMacro(value: number): number {
  return Math.round(value * 10) / 10;
}

function macrosToRowFields(
  macros: MacroProfile | null
): Pick<CompoundComponentFormRow, 'macrosKcal' | 'macrosProteinG' | 'macrosCarbsG' | 'macrosFatG'> {
  return {
    macrosKcal: macros ? Math.round(macros.kcal) : null,
    macrosProteinG: macros ? roundMacro(macros.proteinG) : null,
    macrosCarbsG: macros ? roundMacro(macros.carbsG) : null,
    macrosFatG: macros ? roundMacro(macros.fatG) : null,
  };
}

export function createEmptyComponentRow(): CompoundComponentFormRow {
  return {
    id: generateComponentRowId(),
    source: 'adhoc',
    sourceId: '',
    label: '',
    eatGrams: 100,
    stepGrams: 25,
    aisle: 'other',
    macrosKcal: null,
    macrosProteinG: null,
    macrosCarbsG: null,
    macrosFatG: null,
  };
}

export function createEmptyBuilderModel(): CompoundMealBuilderFormModel {
  return { customLabel: '', components: [createEmptyComponentRow()] };
}

/**
 * Derives a Recipe-linked component's per-100g macros through the engine's shared
 * `macrosPer100gFromPortion`: `cachedPerPortionMacros` scaled by
 * `100 / unitConversions.gramsPerPortion` — the same derivation the API applies for
 * live `computedMacros`. Returns `null` when either source is missing, so the builder
 * offers inline grams/macros entry with a helper hint instead of blocking.
 */
export function macrosPer100gFromRecipe(recipe: RecipeResponse): MacroProfile | null {
  return macrosPer100gFromPortion(recipe.cachedPerPortionMacros, recipe.unitConversions.gramsPerPortion);
}

/**
 * The single macro-derivation policy for Compound Meal components (issue #53), shared
 * by the card and the store's `dayMacros`: a recipe-linked component resolves live from
 * the referenced recipe — matching recipe entries and the API response mapper — falling
 * back to the component's stored `macrosPer100g` snapshot when the recipe is unavailable
 * (deleted recipe, missing cache or conversion metadata), and `null` (zero contribution)
 * when neither resolves. Product-linked and ad-hoc components carry their own
 * `macrosPer100g`.
 */
export function resolveComponentMacrosPer100g(
  component: CompoundMealComponent,
  recipesById: Readonly<Record<string, RecipeResponse>>
): MacroProfile | null {
  const recipe = component.recipeId ? recipesById[component.recipeId] : undefined;
  return (recipe ? macrosPer100gFromRecipe(recipe) : null) ?? component.macrosPer100g ?? null;
}

/** Prefills a row from a picked Recipe: title, per-100g macros (when derivable). */
export function applyRecipeToRow(row: CompoundComponentFormRow, recipe: RecipeResponse): CompoundComponentFormRow {
  return {
    ...row,
    source: 'recipe',
    sourceId: recipe.id,
    label: recipe.title,
    aisle: 'other',
    ...macrosToRowFields(macrosPer100gFromRecipe(recipe)),
  };
}

/** Prefills a row from a picked Product: name (+ brand), per-100g macros, aisle. */
export function applyProductToRow(row: CompoundComponentFormRow, product: ProductResponse): CompoundComponentFormRow {
  const label = product.brand ? `${product.name} (${product.brand})` : product.name;
  return {
    ...row,
    source: 'product',
    sourceId: product.id,
    label,
    aisle: product.aisle,
    ...macrosToRowFields(product.macrosPer100g),
  };
}

/**
 * Switches a row's source, clearing linked pick, label, macros, and aisle so a stale
 * recipe/product pre-fill never contradicts the new source. Grams and step survive.
 */
export function withComponentSource(
  row: CompoundComponentFormRow,
  source: CompoundComponentSource
): CompoundComponentFormRow {
  if (row.source === source) return row;
  return {
    ...row,
    source,
    sourceId: '',
    label: '',
    aisle: 'other',
    macrosKcal: null,
    macrosProteinG: null,
    macrosCarbsG: null,
    macrosFatG: null,
  };
}

/** Maps a stored component back to a builder row for Edit meal (source from its link). */
export function componentToFormRow(component: CompoundMealComponent): CompoundComponentFormRow {
  const source: CompoundComponentSource = component.recipeId ? 'recipe' : component.productId ? 'product' : 'adhoc';
  return {
    id: component.id,
    source,
    sourceId: component.recipeId ?? component.productId ?? '',
    label: component.label,
    eatGrams: component.eatGrams,
    stepGrams: component.stepGrams,
    aisle: component.aisle ?? 'other',
    macrosKcal: component.macrosPer100g?.kcal ?? null,
    macrosProteinG: component.macrosPer100g?.proteinG ?? null,
    macrosCarbsG: component.macrosPer100g?.carbsG ?? null,
    macrosFatG: component.macrosPer100g?.fatG ?? null,
  };
}

/** Pre-populates the builder model from an existing compound entry (Edit meal). */
export function entryToBuilderModel(entry: MealPlanEntryResponse): CompoundMealBuilderFormModel {
  const components = entry.components ?? [];
  return {
    customLabel: entry.customLabel ?? '',
    components: components.length > 0 ? components.map(componentToFormRow) : [createEmptyComponentRow()],
  };
}

/**
 * Derives the default `customLabel` for a compound entry: component labels joined with
 * ` · `, truncated to the contract's 180-character limit, or `fallback` (the translated
 * "Compound meal") when no component is named yet.
 */
export function deriveCompoundCustomLabel(components: readonly { readonly label: string }[], fallback: string): string {
  const labels = components.map(component => component.label.trim()).filter(label => label.length > 0);
  if (labels.length === 0) return fallback;

  const joined = labels.join(' · ');
  if (joined.length <= CUSTOM_LABEL_MAX_LENGTH) return joined;
  return `${joined.slice(0, CUSTOM_LABEL_MAX_LENGTH - 1).trimEnd()}…`;
}

function optionalTrimmed(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function hasAnyMacroValue(row: CompoundComponentFormRow): boolean {
  return row.macrosKcal !== null || row.macrosProteinG !== null || row.macrosCarbsG !== null || row.macrosFatG !== null;
}

/**
 * Converts UI form state (nullable macro inputs, `''`-before-pick ids) into the
 * `@kajet/shared-contracts` `CompoundMealComponent` shape. Absent optionals are
 * omitted entirely so Zod — never the UI — decides what counts as invalid; a
 * partially typed macro profile keeps its `null` holes for precise field errors.
 */
function normalizeComponentForValidation(row: CompoundComponentFormRow): unknown {
  const recipeId = row.source === 'recipe' ? optionalTrimmed(row.sourceId) : undefined;
  const productId = row.source === 'product' ? optionalTrimmed(row.sourceId) : undefined;

  return {
    id: row.id,
    // Preserve the empty string when blank so Zod flags `label` as required.
    label: row.label.trim(),
    // `null` grams fold to 0 so `positive()` reports the field instead of dropping it.
    eatGrams: row.eatGrams ?? 0,
    stepGrams: row.stepGrams,
    ...(recipeId ? { recipeId } : {}),
    ...(productId ? { productId } : {}),
    aisle: row.aisle,
    ...(hasAnyMacroValue(row)
      ? {
          macrosPer100g: {
            kcal: row.macrosKcal,
            proteinG: row.macrosProteinG,
            carbsG: row.macrosCarbsG,
            fatG: row.macrosFatG,
          },
        }
      : {}),
  };
}

function toValidatableBuilderInput(model: CompoundMealBuilderFormModel): unknown {
  const customLabel = optionalTrimmed(model.customLabel);
  return {
    ...(customLabel ? { customLabel } : {}),
    components: model.components.map(normalizeComponentForValidation),
  };
}

const BuilderOutputSchema = z.object({
  customLabel: z.string().trim().min(1).max(CUSTOM_LABEL_MAX_LENGTH).optional(),
  components: z.array(CompoundMealComponentSchema).min(1),
});

/**
 * The builder's single validation source: the shared-contracts `CompoundMealComponentSchema`
 * per row (link-or-macros refine, `stepGrams` 25|50, positive `eatGrams`) over a
 * non-empty array, fed by the UI form model through `z.preprocess` — the same pattern
 * the recipe editor uses over `CreateRecipeSchema`.
 */
export function createCompoundMealBuilderSchema(): z.ZodType<CompoundMealBuilderOutput, CompoundMealBuilderFormModel> {
  return z.preprocess<unknown, typeof BuilderOutputSchema, CompoundMealBuilderFormModel>(
    model => toValidatableBuilderInput(model),
    BuilderOutputSchema
  );
}

/**
 * Typed payload mapper for a validated builder model. Called only after `submit()`
 * validation passed, so the `?? 0` macro bridges are unreachable type-level fillers,
 * not silent data loss.
 */
export function toCompoundComponents(model: CompoundMealBuilderFormModel): CompoundMealComponent[] {
  return model.components.map(row => {
    const macros = hasAnyMacroValue(row)
      ? {
          kcal: row.macrosKcal ?? 0,
          proteinG: row.macrosProteinG ?? 0,
          carbsG: row.macrosCarbsG ?? 0,
          fatG: row.macrosFatG ?? 0,
        }
      : undefined;
    const recipeId = row.source === 'recipe' ? optionalTrimmed(row.sourceId) : undefined;
    const productId = row.source === 'product' ? optionalTrimmed(row.sourceId) : undefined;

    return {
      id: row.id,
      label: row.label.trim().slice(0, COMPONENT_LABEL_MAX_LENGTH),
      eatGrams: row.eatGrams ?? 0,
      stepGrams: row.stepGrams,
      aisle: row.aisle,
      ...(recipeId ? { recipeId } : {}),
      ...(productId ? { productId } : {}),
      ...(macros ? { macrosPer100g: macros } : {}),
    };
  });
}
