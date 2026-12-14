import { PrismaService } from '@core/index';
import {
  calculateRecipeMealMacros,
  formatConvertedEatAmount,
  scaleIngredientsForCookPortions,
} from '@kajet/nutrition-engine';
import type { Language, RecipePdfQuery } from '@kajet/shared-contracts';
import { Injectable, NotFoundException } from '@nestjs/common';

import { Language as PrismaLanguage } from '../../generated/prisma/client';
import { getPdfLabels } from './pdf/recipe-pdf.i18n';
import { fetchSafeRecipeImage } from './pdf/recipe-pdf.image';
import { renderRecipePdfBuffer } from './pdf/recipe-pdf.template';
import { mapRecipeToResponse, RECIPE_SELECT } from './recipe.mapper';

export interface GeneratedRecipePdf {
  buffer: Buffer;
  filename: string;
}

const POLISH_TRANSLITERATION: Record<string, string> = {
  ą: 'a',
  ć: 'c',
  ę: 'e',
  ł: 'l',
  ń: 'n',
  ó: 'o',
  ś: 's',
  ź: 'z',
  ż: 'z',
};

function buildPdfFilename(title: string, recipeId: string): string {
  const ascii = title
    .toLowerCase()
    .replace(/[ąćęłńóśźż]/g, char => POLISH_TRANSLITERATION[char] ?? char)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

  const slug = ascii.length > 0 ? ascii : `recipe-${recipeId.slice(0, 8)}`;
  return `${slug}.pdf`;
}

function formatLocalizedYield(rawYield: string, pieceUnitSuffix: string): string {
  return rawYield.endsWith(' pcs') ? `${rawYield.slice(0, -4)} ${pieceUnitSuffix}` : rawYield;
}

@Injectable()
export class RecipePdfService {
  readonly #prisma: PrismaService;

  constructor(prisma: PrismaService) {
    this.#prisma = prisma;
  }

  async generateRecipePdf(userId: string, recipeId: string, query: RecipePdfQuery = {}): Promise<GeneratedRecipePdf> {
    const record = await this.#prisma.recipe.findFirst({
      where: { id: recipeId, ownerUserId: userId },
      select: RECIPE_SELECT,
    });
    if (!record) throw new NotFoundException('Recipe not found');

    const recipe = mapRecipeToResponse(record);
    const lang = await this.#resolveLanguage(userId, query.lang);
    const labels = getPdfLabels(lang);
    const portions = query.portions ?? recipe.baseServings;
    const unit = query.unit ?? 'portion';

    const yieldLabel = formatLocalizedYield(
      formatConvertedEatAmount(portions, unit, recipe.unitConversions),
      labels.pieceUnitSuffix
    );
    const scaledIngredients = scaleIngredientsForCookPortions(
      recipe.ingredients.map(ing => ({
        id: ing.id,
        name: ing.customName ?? ing.productId ?? labels.ingredientFallback,
        quantity: ing.quantity,
        unit: ing.unit,
        aisle: ing.aisle,
      })),
      recipe.baseServings,
      portions
    );

    const scaledMacros = recipe.cachedPerPortionMacros
      ? calculateRecipeMealMacros(recipe.cachedPerPortionMacros, portions, 'portion', recipe.unitConversions)
      : null;

    const imageBuffer = recipe.imageUrl ? await fetchSafeRecipeImage(recipe.imageUrl) : null;
    const buffer = await renderRecipePdfBuffer({
      recipe,
      lang,
      yieldLabel,
      portions,
      scaledIngredients,
      scaledMacros,
      imageBuffer,
    });

    return {
      buffer,
      filename: buildPdfFilename(recipe.title, recipe.id),
    };
  }

  async #resolveLanguage(userId: string, explicitLang?: Language): Promise<Language> {
    if (explicitLang) return explicitLang;

    const user = await this.#prisma.user.findUnique({
      where: { id: userId },
      select: { language: true },
    });
    return user?.language === PrismaLanguage.pl ? 'pl' : 'en';
  }
}
