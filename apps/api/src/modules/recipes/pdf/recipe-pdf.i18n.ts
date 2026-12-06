import type { EquipmentType, Language, MealSlot, RecipeSourcePlatform } from '@kajet/shared-contracts';

export interface PdfLabels {
  slots: Record<MealSlot, string>;
  equipment: Record<EquipmentType, string>;
  platforms: Record<RecipeSourcePlatform, string>;
  originImported: string;
  originOriginal: string;
  activeTime: string;
  totalTime: string;
  yieldLabel: string;
  minutesShort: string;
  nutritionHeading: string;
  kcal: string;
  protein: string;
  carbs: string;
  fat: string;
  equipmentHeading: string;
  familyNoteHeading: string;
  ingredientsHeading: string;
  pantryStaple: string;
  optionalIngredient: string;
  stepsHeading: string;
  stepPrefix: string;
  timerPrefix: string;
  stepIngredientsPrefix: string;
  attributionAuthor: string;
  attributionSource: string;
  attributionImportedNotice: string;
  attributionOriginalNotice: string;
  ingredientFallback: string;
  pieceUnitSuffix: string;
}

const EN_LABELS: PdfLabels = {
  slots: {
    breakfast: 'Breakfast',
    lunch_dinner: 'Lunch / Dinner',
    supper: 'Supper',
    snack_other: 'Snack / Other',
  },
  equipment: {
    pan: 'Skillet / Pan',
    pot: 'Pot',
    oven: 'Oven',
    blender: 'Blender',
    baking_sheet: 'Baking sheet',
    air_fryer: 'Air fryer',
    food_processor: 'Food processor',
    knife_board: 'Knife & board',
    bowl: 'Bowl',
  },
  platforms: {
    blog: 'Blog',
    youtube: 'YouTube',
    pdf: 'PDF',
    instagram: 'Instagram',
    other: 'Other source',
  },
  originImported: 'Private (Imported)',
  originOriginal: 'Own recipe',
  activeTime: 'Active',
  totalTime: 'Total',
  yieldLabel: 'Yield',
  minutesShort: 'min',
  nutritionHeading: 'Nutrition (scaled)',
  kcal: 'kcal',
  protein: 'Protein',
  carbs: 'Carbs',
  fat: 'Fat',
  equipmentHeading: 'Equipment',
  familyNoteHeading: 'Family Note',
  ingredientsHeading: 'Ingredients',
  pantryStaple: 'pantry',
  optionalIngredient: 'optional',
  stepsHeading: 'Preparation',
  stepPrefix: 'Step',
  timerPrefix: 'Timer',
  stepIngredientsPrefix: 'Use',
  attributionAuthor: 'Author',
  attributionSource: 'Source',
  attributionImportedNotice: 'Private personal copy in Kajet (ADR-0002) — do not redistribute publicly.',
  attributionOriginalNotice: 'Prepared with Kajet — family kitchen notebook.',
  ingredientFallback: 'Ingredient',
  pieceUnitSuffix: 'pcs',
};

const PL_LABELS: PdfLabels = {
  slots: {
    breakfast: 'Śniadanie',
    lunch_dinner: 'Obiad',
    supper: 'Kolacja',
    snack_other: 'Przekąska / Inne',
  },
  equipment: {
    pan: 'Patelnia',
    pot: 'Garnek',
    oven: 'Piekarnik',
    blender: 'Blender',
    baking_sheet: 'Blacha do pieczenia',
    air_fryer: 'Frytkownica beztłuszczowa',
    food_processor: 'Robot kuchenny',
    knife_board: 'Deska i nóż',
    bowl: 'Miska',
  },
  platforms: {
    blog: 'Blog',
    youtube: 'YouTube',
    pdf: 'PDF',
    instagram: 'Instagram',
    other: 'Inne źródło',
  },
  originImported: 'Prywatny (Zaimportowany)',
  originOriginal: 'Własny przepis',
  activeTime: 'Czas aktywny',
  totalTime: 'Łącznie',
  yieldLabel: 'Porcje',
  minutesShort: 'min',
  nutritionHeading: 'Wartości odżywcze (skalowane)',
  kcal: 'kcal',
  protein: 'Białko',
  carbs: 'Węglowodany',
  fat: 'Tłuszcz',
  equipmentHeading: 'Potrzebny sprzęt',
  familyNoteHeading: 'Notatka rodzinna',
  ingredientsHeading: 'Składniki',
  pantryStaple: 'spiżarnia',
  optionalIngredient: 'opcjonalnie',
  stepsHeading: 'Przygotowanie',
  stepPrefix: 'Krok',
  timerPrefix: 'Minutnik',
  stepIngredientsPrefix: 'Użyj',
  attributionAuthor: 'Autor',
  attributionSource: 'Źródło',
  attributionImportedNotice: 'Prywatna kopia w Kajecie (ADR-0002) — wyłącznie do użytku domowego.',
  attributionOriginalNotice: 'Wygenerowano w Kajecie — rodzinnym przepiśniku.',
  ingredientFallback: 'Składnik',
  pieceUnitSuffix: 'szt.',
};

export function getPdfLabels(lang: Language): PdfLabels {
  return lang === 'pl' ? PL_LABELS : EN_LABELS;
}
