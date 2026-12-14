import type {
  EquipmentType,
  IngredientUnit,
  MacroProfile,
  MealSlot,
  RecipeOriginType,
  SupermarketAisle,
} from '@kajet/shared-contracts';

export interface RecipeIngredientFormRow {
  readonly id: string;
  readonly productId: string;
  readonly customName: string;
  readonly quantity: number | null;
  readonly unit: IngredientUnit;
  readonly aisle: SupermarketAisle;
  readonly optional: boolean;
  readonly isStaple: boolean;
  readonly macrosPer100?: MacroProfile;
  readonly notes: string;
}

export interface RecipeStepFormRow {
  readonly id: string;
  readonly order: number;
  readonly label: string;
  readonly stepText: string;
  readonly timerDuration: string;
  readonly isBackground: boolean;
  readonly dependsOnStepId: string;
  readonly ingredientIds: readonly string[];
}

export interface RecipeUnitConversionsForm {
  readonly yieldLabel: string;
  readonly piecesPerPortion: number | null;
  readonly gramsPerPortion: number | null;
  readonly gramsPerPiece: number | null;
  readonly mlPerPortion: number | null;
}

export interface RecipeMacrosForm {
  readonly kcal: number | null;
  readonly proteinG: number | null;
  readonly carbsG: number | null;
  readonly fatG: number | null;
}

export interface RecipeFormModel {
  readonly title: string;
  readonly sourceType: RecipeOriginType;
  readonly sourceUrl: string;
  readonly sourceAuthor: string;
  readonly sourceAuthorUrl: string;
  readonly isPublic: boolean;
  readonly defaultSlots: readonly MealSlot[];
  readonly imageUrl: string;
  readonly tags: readonly string[];
  readonly activeTimeMinutes: number | null;
  readonly totalTimeMinutes: number | null;
  readonly baseServings: number | null;
  readonly equipment: readonly EquipmentType[];
  readonly note: string;
  readonly unitConversions: RecipeUnitConversionsForm;
  readonly perPortionMacrosOverride: RecipeMacrosForm;
  readonly ingredients: readonly RecipeIngredientFormRow[];
  readonly steps: readonly RecipeStepFormRow[];
}
