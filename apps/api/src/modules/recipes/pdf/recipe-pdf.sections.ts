import type { ScaledIngredient } from '@kajet/nutrition-engine';
import type { RecipeResponse } from '@kajet/shared-contracts';

import type { PdfLabels } from './recipe-pdf.i18n';
import {
  formatPdfNumber,
  formatTimerDuration,
  PDF_COLORS,
  PDF_FONT_BOLD,
  PDF_FONT_REGULAR,
  PDF_PAGE_MARGIN,
} from './recipe-pdf.styles';

export interface PdfRenderContext {
  doc: PDFKit.PDFDocument;
  labels: PdfLabels;
  contentWidth: number;
}

export function ensurePdfSpace(doc: PDFKit.PDFDocument, neededHeight: number): void {
  const bottomLimit = doc.page.height - PDF_PAGE_MARGIN;
  if (doc.y + neededHeight > bottomLimit) {
    doc.addPage();
  }
}

export function drawIngredientsSection(
  ctx: PdfRenderContext,
  recipe: RecipeResponse,
  scaledIngredients: readonly ScaledIngredient[]
): void {
  const { doc, labels, contentWidth } = ctx;
  ensurePdfSpace(doc, 36);
  doc
    .font(PDF_FONT_BOLD)
    .fontSize(13)
    .fillColor(PDF_COLORS.ink)
    .text(labels.ingredientsHeading, PDF_PAGE_MARGIN, doc.y);
  doc.moveDown(0.35);

  scaledIngredients.forEach((scaled, index) => {
    const raw = recipe.ingredients[index];
    const badges: string[] = [];
    if (raw?.isStaple) badges.push(labels.pantryStaple);
    if (raw?.optional) badges.push(labels.optionalIngredient);
    const badgeText = badges.length > 0 ? ` [${badges.join(', ')}]` : '';
    const notesText = raw?.notes ? ` — ${raw.notes}` : '';
    const line = `•  ${formatPdfNumber(scaled.scaledQuantity)} ${scaled.unit}  ${scaled.name}${badgeText}${notesText}`;

    ensurePdfSpace(doc, 18);
    doc
      .font(PDF_FONT_REGULAR)
      .fontSize(10.5)
      .fillColor(PDF_COLORS.ink)
      .text(line, PDF_PAGE_MARGIN + 4, doc.y, { width: contentWidth - 4 });
    doc.moveDown(0.2);
  });

  doc.moveDown(0.6);
}

export function drawStepsSection(
  ctx: PdfRenderContext,
  recipe: RecipeResponse,
  scaledIngredients: readonly ScaledIngredient[]
): void {
  const { doc, labels, contentWidth } = ctx;
  ensureSpaceForStepsHeading(doc, labels);

  const ingredientNameById = new Map(scaledIngredients.map(ing => [ing.id, ing.name]));
  const sortedSteps = [...recipe.steps].sort((a, b) => a.order - b.order);

  sortedSteps.forEach((step, index) => {
    const stepHeaderParts = [`${labels.stepPrefix} ${index + 1}`];
    if (step.label) stepHeaderParts.push(step.label);
    if (step.timerSeconds) {
      stepHeaderParts.push(`${labels.timerPrefix}: ${formatTimerDuration(step.timerSeconds, labels.minutesShort)}`);
    }

    ensurePdfSpace(doc, 42);
    doc
      .font(PDF_FONT_BOLD)
      .fontSize(10.5)
      .fillColor(PDF_COLORS.terracotta)
      .text(stepHeaderParts.join('  ·  '), PDF_PAGE_MARGIN, doc.y, { width: contentWidth });

    doc
      .font(PDF_FONT_REGULAR)
      .fontSize(10.5)
      .fillColor(PDF_COLORS.ink)
      .text(step.instruction, PDF_PAGE_MARGIN + 8, doc.y + 2, { width: contentWidth - 8 });

    if (step.ingredientIds.length > 0) {
      const names = step.ingredientIds
        .map(id => ingredientNameById.get(id))
        .filter((name): name is string => Boolean(name));
      if (names.length > 0) {
        doc
          .font(PDF_FONT_REGULAR)
          .fontSize(9)
          .fillColor(PDF_COLORS.mutedInk)
          .text(`${labels.stepIngredientsPrefix}: ${names.join(', ')}`, PDF_PAGE_MARGIN + 8, doc.y + 2, {
            width: contentWidth - 8,
          });
      }
    }

    doc.moveDown(0.55);
  });
}

function ensureSpaceForStepsHeading(doc: PDFKit.PDFDocument, labels: PdfLabels): void {
  ensurePdfSpace(doc, 36);
  doc.font(PDF_FONT_BOLD).fontSize(13).fillColor(PDF_COLORS.ink).text(labels.stepsHeading, PDF_PAGE_MARGIN, doc.y);
  doc.moveDown(0.4);
}

export function drawAttributionFooter(ctx: PdfRenderContext, recipe: RecipeResponse): void {
  const { doc, labels, contentWidth } = ctx;
  ensurePdfSpace(doc, 68);
  doc.moveDown(0.5);
  const lineY = doc.y;
  doc
    .moveTo(PDF_PAGE_MARGIN, lineY)
    .lineTo(PDF_PAGE_MARGIN + contentWidth, lineY)
    .strokeColor(PDF_COLORS.border)
    .lineWidth(1)
    .stroke();
  doc.y = lineY + 10;

  if (recipe.sourceType === 'imported') {
    const sourceDetails: string[] = [labels.originImported];
    if (recipe.sourcePlatform) sourceDetails.push(labels.platforms[recipe.sourcePlatform]);
    if (recipe.sourceName) sourceDetails.push(`${labels.attributionSource}: ${recipe.sourceName}`);
    if (recipe.sourceAuthor) sourceDetails.push(`${labels.attributionAuthor}: ${recipe.sourceAuthor}`);

    doc
      .font(PDF_FONT_BOLD)
      .fontSize(9)
      .fillColor(PDF_COLORS.ink)
      .text(sourceDetails.join('  ·  '), PDF_PAGE_MARGIN, doc.y, { width: contentWidth });

    if (recipe.sourceUrl) {
      doc
        .font(PDF_FONT_REGULAR)
        .fontSize(8.5)
        .fillColor(PDF_COLORS.terracotta)
        .text(recipe.sourceUrl, PDF_PAGE_MARGIN, doc.y + 2, {
          width: contentWidth,
          link: recipe.sourceUrl,
          underline: true,
        });
    }

    doc
      .font(PDF_FONT_REGULAR)
      .fontSize(8.5)
      .fillColor(PDF_COLORS.mutedInk)
      .text(labels.attributionImportedNotice, PDF_PAGE_MARGIN, doc.y + 3, { width: contentWidth });
    return;
  }

  const originalParts = [labels.originOriginal];
  if (recipe.sourceAuthor) originalParts.push(`${labels.attributionAuthor}: ${recipe.sourceAuthor}`);
  doc
    .font(PDF_FONT_BOLD)
    .fontSize(9)
    .fillColor(PDF_COLORS.ink)
    .text(originalParts.join('  ·  '), PDF_PAGE_MARGIN, doc.y, { width: contentWidth });
  doc
    .font(PDF_FONT_REGULAR)
    .fontSize(8.5)
    .fillColor(PDF_COLORS.mutedInk)
    .text(labels.attributionOriginalNotice, PDF_PAGE_MARGIN, doc.y + 2, { width: contentWidth });
}
