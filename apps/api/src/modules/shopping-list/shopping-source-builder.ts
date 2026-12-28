import type { PrismaService } from '@core/index';
import type { CompoundShoppingComponent, ScalableIngredient, ShoppingAggregationSource } from '@kajet/nutrition-engine';
import type { CompoundMealComponent, RecipeIngredient } from '@kajet/shared-contracts';
import { UnitConversionsSchema } from '@kajet/shared-contracts';

import { formatPlanDate, parseStoredComponents } from '../meal-plans/meal-plan.mapper';
import { parseRecipeIngredientsJson } from '../recipes/recipe.mapper';
import {
  SHOPPING_RECIPE_SELECT,
  type ShoppingRecipeSource,
  type ShoppingSourceEntryRecord,
} from './shopping-list.mapper';

/**
 * Builds the aggregation engine's sources from Household Meal Plan Entries: recipe entries
 * scale their recipe's ingredients, Compound Meal components expand through their linked
 * recipe when resolvable, and Eating Out, Quick Kcal, deleted-recipe history, and
 * non-positive portion/serving rows contribute nothing.
 */
export class ShoppingSourceBuilder {
  readonly #prisma: PrismaService;

  constructor(prisma: PrismaService) {
    this.#prisma = prisma;
  }

  async build(
    memberIds: readonly string[],
    entries: readonly ShoppingSourceEntryRecord[]
  ): Promise<ShoppingAggregationSource[]> {
    const recipes = await this.#loadReferencedRecipes(memberIds, entries);
    const productNames = await this.#loadReferencedProductNames(memberIds, recipes, entries);
    return entries.flatMap(entry => this.#entryToSources(entry, recipes, productNames));
  }

  async #loadReferencedRecipes(
    memberIds: readonly string[],
    entries: readonly ShoppingSourceEntryRecord[]
  ): Promise<ReadonlyMap<string, ShoppingRecipeSource>> {
    const recipeIds = new Set<string>();
    for (const entry of entries) {
      if (entry.recipeId) recipeIds.add(entry.recipeId);
      for (const component of parseStoredComponents(entry.components) ?? []) {
        if (component.recipeId) recipeIds.add(component.recipeId);
      }
    }
    if (recipeIds.size === 0) return new Map();

    const recipes = await this.#prisma.recipe.findMany({
      where: { id: { in: [...recipeIds] }, ownerUserId: { in: [...memberIds] } },
      select: SHOPPING_RECIPE_SELECT,
    });
    return new Map(recipes.map(recipe => [recipe.id, recipe]));
  }

  async #loadReferencedProductNames(
    memberIds: readonly string[],
    recipes: ReadonlyMap<string, ShoppingRecipeSource>,
    entries: readonly ShoppingSourceEntryRecord[]
  ): Promise<ReadonlyMap<string, string>> {
    const recipeProductIds = [...recipes.values()].flatMap(recipe =>
      parseRecipeIngredientsJson(recipe.ingredients)
        .map(ingredient => ingredient.productId)
        .filter((id): id is string => id !== undefined)
    );
    const componentProductIds = entries.flatMap(entry =>
      (parseStoredComponents(entry.components) ?? [])
        .map(component => component.productId)
        .filter((id): id is string => id !== undefined)
    );
    const productIds = new Set([...recipeProductIds, ...componentProductIds]);
    if (productIds.size === 0) return new Map();

    const products = await this.#prisma.product.findMany({
      where: { id: { in: [...productIds] }, OR: [{ ownerUserId: { in: [...memberIds] } }, { ownerUserId: null }] },
      select: { id: true, name: true },
    });
    return new Map(products.map(product => [product.id, product.name]));
  }

  #entryToSources(
    entry: ShoppingSourceEntryRecord,
    recipes: ReadonlyMap<string, ShoppingRecipeSource>,
    productNames: ReadonlyMap<string, string>
  ): ShoppingAggregationSource[] {
    if (entry.eatingOut || entry.cookPortions <= 0) return [];
    if (entry.recipeId) return this.#recipeEntryToSources(entry, recipes, productNames);

    const components = parseStoredComponents(entry.components);
    if (!components || components.length === 0) return [];
    return [
      {
        memberId: entry.userId,
        label: entry.customLabel ?? components[0].label,
        cookPortions: entry.cookPortions,
        components: components.map(component => this.#toCompoundComponent(component, recipes, productNames)),
        planDate: formatPlanDate(entry.planDate),
        mealPlanEntryId: entry.id,
      },
    ];
  }

  #recipeEntryToSources(
    entry: ShoppingSourceEntryRecord,
    recipes: ReadonlyMap<string, ShoppingRecipeSource>,
    productNames: ReadonlyMap<string, string>
  ): ShoppingAggregationSource[] {
    const recipe = entry.recipeId ? recipes.get(entry.recipeId) : undefined;
    if (!recipe || recipe.baseServings <= 0) return [];
    const ingredients = parseRecipeIngredientsJson(recipe.ingredients).flatMap(ingredient =>
      this.#toScalableIngredient(ingredient, productNames)
    );
    if (ingredients.length === 0) return [];

    return [
      {
        memberId: entry.userId,
        label: recipe.title,
        baseServings: recipe.baseServings,
        cookPortions: entry.cookPortions,
        ingredients,
        planDate: formatPlanDate(entry.planDate),
        mealPlanEntryId: entry.id,
      },
    ];
  }

  #toScalableIngredient(ingredient: RecipeIngredient, productNames: ReadonlyMap<string, string>): ScalableIngredient[] {
    const name = ingredient.customName ?? (ingredient.productId ? productNames.get(ingredient.productId) : undefined);
    if (!name) return [];
    return [
      {
        id: ingredient.id,
        productId: ingredient.productId && productNames.has(ingredient.productId) ? ingredient.productId : undefined,
        name,
        quantity: ingredient.quantity,
        unit: ingredient.unit,
        aisle: ingredient.aisle,
      },
    ];
  }

  #toCompoundComponent(
    component: CompoundMealComponent,
    recipes: ReadonlyMap<string, ShoppingRecipeSource>,
    productNames: ReadonlyMap<string, string>
  ): CompoundShoppingComponent {
    const recipe = component.recipeId ? recipes.get(component.recipeId) : undefined;
    const conversions = recipe ? UnitConversionsSchema.safeParse(recipe.unitConversions ?? {}) : undefined;
    const gramsPerPortion = conversions?.success ? conversions.data.gramsPerPortion : undefined;

    return {
      label: component.label,
      eatGrams: component.eatGrams,
      aisle: component.aisle,
      productId: component.productId && productNames.has(component.productId) ? component.productId : undefined,
      recipeId: recipe?.id,
      gramsPerPortion,
      baseServings: recipe?.baseServings,
      ingredients: recipe
        ? parseRecipeIngredientsJson(recipe.ingredients).flatMap(ingredient =>
            this.#toScalableIngredient(ingredient, productNames)
          )
        : undefined,
    };
  }
}
