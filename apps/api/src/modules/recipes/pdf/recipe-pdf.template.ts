import { join } from 'node:path';

import PDFDocument from 'pdfkit';

import type { MacroTotals, ScaledIngredient } from '@kajet/nutrition-engine';
import type { Language, RecipeResponse } from '@kajet/shared-contracts';

import { getPdfLabels } from './recipe-pdf.i18n';
import {
  drawAttributionFooter,
  drawIngredientsSection,
  drawStepsSection,
  ensurePdfSpace,
  type PdfRenderContext,
} from './recipe-pdf.sections';
import {
  formatPdfNumber,
  loadPdfPlaceholderImage,
  PDF_COLORS,
  PDF_FONT_BOLD,
  PDF_FONT_REGULAR,
  PDF_PAGE_MARGIN,
  resolvePdfFontsDir,
} from './recipe-pdf.styles';

export interface RecipePdfRenderInput {
  recipe: RecipeResponse;
  lang: Language;
  yieldLabel: string;
  portions?: number;
  scaledIngredients: readonly ScaledIngredient[];
  scaledMacros: MacroTotals | null;
  imageBuffer: Buffer | null;
}

function paintPageBackground(doc: PDFKit.PDFDocument): void {
  doc.save();
  doc.rect(0, 0, doc.page.width, doc.page.height).fill(PDF_COLORS.paperBg);
  doc.restore();
}

function drawVectorPlateFallback(doc: PDFKit.PDFDocument, startY: number, thumbSize: number): void {
  doc
    .roundedRect(PDF_PAGE_MARGIN, startY, thumbSize, thumbSize, 10)
    .fillAndStroke(PDF_COLORS.defaultTint, PDF_COLORS.border);

  // Minimal plate glyph fallback if the bundled placeholder image is unavailable.
  const cx = PDF_PAGE_MARGIN + thumbSize / 2;
  const cy = startY + thumbSize / 2;
  doc
    .lineWidth(2)
    .strokeColor(PDF_COLORS.mutedInk)
    .circle(cx, cy, thumbSize * 0.28)
    .stroke();
  doc
    .lineWidth(1.5)
    .strokeColor(PDF_COLORS.mutedInk)
    .circle(cx, cy, thumbSize * 0.17)
    .stroke();
}

function drawImageThumb(
  doc: PDFKit.PDFDocument,
  imageBuffer: Buffer,
  startY: number,
  thumbSize: number,
  mode: 'fit' | 'cover'
): boolean {
  doc.save();
  try {
    doc.roundedRect(PDF_PAGE_MARGIN, startY, thumbSize, thumbSize, 10).clip();
    const imageOptions: PDFKit.Mixins.ImageOption =
      mode === 'cover'
        ? { cover: [thumbSize, thumbSize], align: 'center', valign: 'center' }
        : { fit: [thumbSize, thumbSize], align: 'center', valign: 'center' };
    doc.image(imageBuffer, PDF_PAGE_MARGIN, startY, imageOptions);
    doc.restore();
    doc
      .roundedRect(PDF_PAGE_MARGIN, startY, thumbSize, thumbSize, 10)
      .strokeColor(PDF_COLORS.border)
      .lineWidth(1)
      .stroke();
    return true;
  } catch {
    doc.restore();
    return false;
  }
}

function drawRecipeThumb(
  doc: PDFKit.PDFDocument,
  imageBuffer: Buffer | null,
  placeholderBuffer: Buffer | null,
  startY: number,
  thumbSize: number
): void {
  if (imageBuffer && drawImageThumb(doc, imageBuffer, startY, thumbSize, 'fit')) {
    return;
  }
  if (placeholderBuffer && drawImageThumb(doc, placeholderBuffer, startY, thumbSize, 'cover')) {
    return;
  }
  drawVectorPlateFallback(doc, startY, thumbSize);
}

function drawHeroHeader(ctx: PdfRenderContext, input: RecipePdfRenderInput, placeholderBuffer: Buffer | null): void {
  const { doc, labels, contentWidth } = ctx;
  const { recipe, yieldLabel, imageBuffer } = input;
  const startY = doc.y;
  const thumbSize = 84;
  const textX = PDF_PAGE_MARGIN + thumbSize + 16;
  const textWidth = contentWidth - thumbSize - 16;

  drawRecipeThumb(doc, imageBuffer, placeholderBuffer, startY, thumbSize);

  const originLabel = recipe.sourceType === 'imported' ? labels.originImported : labels.originOriginal;
  const slotLabel =
    recipe.defaultSlots.length > 0 ? recipe.defaultSlots.map(slot => labels.slots[slot]).join(' · ') : null;
  const badgeLine = slotLabel ? `${slotLabel}  ·  ${originLabel}` : originLabel;

  doc.font(PDF_FONT_BOLD).fontSize(9).fillColor(PDF_COLORS.terracotta).text(badgeLine.toUpperCase(), textX, startY, {
    width: textWidth,
  });

  doc
    .font(PDF_FONT_BOLD)
    .fontSize(18)
    .fillColor(PDF_COLORS.ink)
    .text(recipe.title, textX, doc.y + 3, { width: textWidth });

  const metaLine = [
    `${labels.activeTime}: ${recipe.activeTimeMinutes} ${labels.minutesShort}`,
    `${labels.totalTime}: ${recipe.totalTimeMinutes} ${labels.minutesShort}`,
    `${labels.yieldLabel}: ${yieldLabel}`,
  ].join('  ·  ');

  doc
    .font(PDF_FONT_REGULAR)
    .fontSize(10)
    .fillColor(PDF_COLORS.mutedInk)
    .text(metaLine, textX, doc.y + 5, { width: textWidth });

  if (recipe.tags.length > 0) {
    doc
      .font(PDF_FONT_REGULAR)
      .fontSize(9)
      .fillColor(PDF_COLORS.sage)
      .text(recipe.tags.join('  '), textX, doc.y + 4, { width: textWidth });
  }

  doc.y = Math.max(doc.y + 12, startY + thumbSize + 14);
}

function drawMacroSummary(ctx: PdfRenderContext, macros: MacroTotals): void {
  const { doc, labels, contentWidth } = ctx;
  ensurePdfSpace(doc, 46);
  const boxY = doc.y;
  doc.roundedRect(PDF_PAGE_MARGIN, boxY, contentWidth, 34, 8).fillAndStroke(PDF_COLORS.sageTint, PDF_COLORS.border);

  const summary =
    `${labels.nutritionHeading}:  ` +
    `${macros.kcal} ${labels.kcal}   ·   ` +
    `${labels.protein}: ${formatPdfNumber(macros.proteinG)} g   ·   ` +
    `${labels.carbs}: ${formatPdfNumber(macros.carbsG)} g   ·   ` +
    `${labels.fat}: ${formatPdfNumber(macros.fatG)} g`;

  doc
    .font(PDF_FONT_BOLD)
    .fontSize(9.5)
    .fillColor(PDF_COLORS.sage)
    .text(summary, PDF_PAGE_MARGIN + 12, boxY + 11, { width: contentWidth - 24 });

  doc.y = boxY + 46;
}

function drawEquipmentSection(ctx: PdfRenderContext, equipment: RecipeResponse['equipment']): void {
  if (equipment.length === 0) return;
  const { doc, labels, contentWidth } = ctx;
  const equipmentText = equipment.map(item => labels.equipment[item]).join('  ·  ');
  ensurePdfSpace(doc, 32);
  doc
    .font(PDF_FONT_BOLD)
    .fontSize(10)
    .fillColor(PDF_COLORS.ink)
    .text(`${labels.equipmentHeading}: `, PDF_PAGE_MARGIN, doc.y, { continued: true, width: contentWidth });
  doc.font(PDF_FONT_REGULAR).fontSize(10).fillColor(PDF_COLORS.mutedInk).text(equipmentText);
  doc.moveDown(0.5);
}

function drawFamilyNote(ctx: PdfRenderContext, note: string | null): void {
  if (!note) return;
  const { doc, labels, contentWidth } = ctx;
  const textWidth = contentWidth - 28;
  doc.font(PDF_FONT_REGULAR).fontSize(10);
  const textHeight = doc.heightOfString(note, { width: textWidth });
  const boxHeight = textHeight + 34;

  ensurePdfSpace(doc, boxHeight + 10);
  const boxY = doc.y;

  doc
    .roundedRect(PDF_PAGE_MARGIN, boxY, contentWidth, boxHeight, 8)
    .fillAndStroke(PDF_COLORS.amberBg, PDF_COLORS.amberBorder);
  doc
    .font(PDF_FONT_BOLD)
    .fontSize(9.5)
    .fillColor(PDF_COLORS.terracotta)
    .text(labels.familyNoteHeading, PDF_PAGE_MARGIN + 14, boxY + 10, { width: textWidth });
  doc
    .font(PDF_FONT_REGULAR)
    .fontSize(10)
    .fillColor(PDF_COLORS.ink)
    .text(note, PDF_PAGE_MARGIN + 14, boxY + 24, { width: textWidth });

  doc.y = boxY + boxHeight + 12;
}

/** Renders a full warm-paper "Kartka z Kajetu" PDF card buffer via PDFKit. */
export async function renderRecipePdfBuffer(input: RecipePdfRenderInput): Promise<Buffer> {
  const fontsDir = resolvePdfFontsDir();
  const placeholderBuffer = loadPdfPlaceholderImage();
  const labels = getPdfLabels(input.lang);

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: PDF_PAGE_MARGIN,
      info: {
        Title: input.recipe.title,
        Creator: 'Kajet',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Uint8Array) => {
      chunks.push(Buffer.from(chunk));
    });
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.on('pageAdded', () => paintPageBackground(doc));

    doc.registerFont(PDF_FONT_REGULAR, join(fontsDir, 'NotoSans-Regular.ttf'));
    doc.registerFont(PDF_FONT_BOLD, join(fontsDir, 'NotoSans-Bold.ttf'));

    paintPageBackground(doc);
    const ctx: PdfRenderContext = {
      doc,
      labels,
      contentWidth: doc.page.width - PDF_PAGE_MARGIN * 2,
    };

    drawHeroHeader(ctx, input, placeholderBuffer);
    if (input.scaledMacros) {
      drawMacroSummary(ctx, input.scaledMacros);
    }
    drawEquipmentSection(ctx, input.recipe.equipment);
    drawFamilyNote(ctx, input.recipe.note);
    drawIngredientsSection(ctx, input.recipe, input.scaledIngredients);
    drawStepsSection(ctx, input.recipe, input.scaledIngredients, input.portions);
    drawAttributionFooter(ctx, input.recipe);

    doc.end();
  });
}
