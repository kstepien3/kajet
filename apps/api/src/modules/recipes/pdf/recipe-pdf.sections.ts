import { parseStepTextSegments, type ScaledIngredient, type StepMentionIngredientInput } from '@kajet/nutrition-engine';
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

/** Everything a single step needs while being drawn, prepared once per recipe. */
interface StepDrawContext {
  doc: PDFKit.PDFDocument;
  labels: PdfLabels;
  contentWidth: number;
  scaleFactor: number;
  mentionIngredients: StepMentionIngredientInput[];
  ingredientNameById: Map<string, string>;
}

function drawStepHeader(ctx: StepDrawContext, step: RecipeResponse['steps'][number], index: number): void {
  const { doc, labels, contentWidth } = ctx;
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
}

function drawStepSegments(ctx: StepDrawContext, step: RecipeResponse['steps'][number]): void {
  const { doc, labels, contentWidth, scaleFactor, mentionIngredients } = ctx;
  const parsedSegments = parseStepTextSegments(
    step.stepText,
    mentionIngredients,
    scaleFactor,
    labels.ingredientFallback
  );
  const segments = parsedSegments.length > 0 ? parsedSegments : [{ kind: 'text' as const, text: step.stepText }];
  segments.forEach((seg, segIdx) => {
    const isLast = segIdx === segments.length - 1;
    doc
      .font(seg.kind === 'mention' ? PDF_FONT_BOLD : PDF_FONT_REGULAR)
      .fontSize(10.5)
      .fillColor(PDF_COLORS.ink);
    if (segIdx === 0) {
      doc.text(seg.text, PDF_PAGE_MARGIN + 8, doc.y + 2, {
        width: contentWidth - 8,
        continued: !isLast,
      });
    } else {
      doc.text(seg.text, { continued: !isLast });
    }
  });
}

function drawStepIngredientNames(ctx: StepDrawContext, step: RecipeResponse['steps'][number]): void {
  const { doc, labels, contentWidth, ingredientNameById } = ctx;
  if (step.ingredientIds.length === 0) return;

  const names = step.ingredientIds
    .map(id => ingredientNameById.get(id))
    .filter((name): name is string => Boolean(name));
  if (names.length === 0) return;

  doc
    .font(PDF_FONT_REGULAR)
    .fontSize(9)
    .fillColor(PDF_COLORS.mutedInk)
    .text(`${labels.stepIngredientsPrefix}: ${names.join(', ')}`, PDF_PAGE_MARGIN + 8, doc.y + 2, {
      width: contentWidth - 8,
    });
}

function drawStep(ctx: StepDrawContext, step: RecipeResponse['steps'][number], index: number): void {
  drawStepHeader(ctx, step, index);
  drawStepSegments(ctx, step);
  drawStepIngredientNames(ctx, step);
  ctx.doc.moveDown(0.55);
}

export function drawStepsSection(
  ctx: PdfRenderContext,
  recipe: RecipeResponse,
  scaledIngredients: readonly ScaledIngredient[],
  portions = recipe.baseServings
): void {
  const { doc, labels } = ctx;
  ensureSpaceForStepsHeading(doc, labels);

  const scaleFactor = recipe.baseServings > 0 ? portions / recipe.baseServings : 1;
  const ingredientNameById = new Map(scaledIngredients.map(ing => [ing.id, ing.name]));
  const mentionIngredients: StepMentionIngredientInput[] = scaledIngredients.map(ing => ({
    id: ing.id,
    name: ing.name,
    unit: ing.unit,
    unitLabel: labels.units[ing.unit],
  }));
  const stepCtx: StepDrawContext = { ...ctx, scaleFactor, mentionIngredients, ingredientNameById };

  const sortedSteps = [...recipe.steps].sort((a, b) => a.order - b.order);
  sortedSteps.forEach((step, index) => {
    drawStep(stepCtx, step, index);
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

  const isImported = recipe.sourceType === 'imported';
  const originLabel = isImported ? labels.originImported : labels.originOriginal;
  const noticeLabel = isImported ? labels.attributionImportedNotice : labels.attributionOriginalNotice;

  // pdfkit stringifies the text argument (TextOptions[] would print "[object
  // Object]"), so the bold line is drawn as chained chunks instead: with
  // `lineBreak: false` each call renders at (doc.x, doc.y) and advances
  // doc.x by the string width, so consecutive calls chain horizontally.
  doc.font(PDF_FONT_BOLD).fontSize(9).fillColor(PDF_COLORS.ink);
  doc.text(originLabel, PDF_PAGE_MARGIN, doc.y, { lineBreak: false });
  if (recipe.sourceAuthor) {
    doc.text('  ·  ', doc.x, doc.y, { lineBreak: false });
    const authorOptions: PDFKit.Mixins.TextOptions = { lineBreak: false };
    if (recipe.sourceAuthorUrl) {
      authorOptions.link = recipe.sourceAuthorUrl;
      authorOptions.underline = true;
    }
    doc.text(`${labels.attributionAuthor}: ${recipe.sourceAuthor}`, doc.x, doc.y, authorOptions);
  }

  doc.x = PDF_PAGE_MARGIN;
  doc.y += doc.currentLineHeight(true);

  if (isImported && recipe.sourceUrl) {
    doc
      .font(PDF_FONT_REGULAR)
      .fontSize(8.5)
      .fillColor(PDF_COLORS.terracotta)
      .text(recipe.sourceUrl, PDF_PAGE_MARGIN, doc.y, {
        width: contentWidth,
        link: recipe.sourceUrl,
        underline: true,
      });
  }

  doc
    .font(PDF_FONT_REGULAR)
    .fontSize(8.5)
    .fillColor(PDF_COLORS.mutedInk)
    .text(noticeLabel, PDF_PAGE_MARGIN, doc.y + 3, { width: contentWidth });
}
