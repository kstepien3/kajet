import { join } from 'node:path';

import PDFDocument from 'pdfkit';

import type { RecipeResponse } from '@kajet/shared-contracts';

import { getPdfLabels } from './recipe-pdf.i18n';
import { drawAttributionFooter, drawStepsSection } from './recipe-pdf.sections';
import { PDF_FONT_BOLD, PDF_FONT_REGULAR, PDF_PAGE_MARGIN, resolvePdfFontsDir } from './recipe-pdf.styles';

const SOURCE_URL = 'https://kuchnia.example.com/zurek-slaski';
const AUTHOR_NAME = 'Zofia Kowalska';
const AUTHOR_URL = 'https://kuchnia.example.com/zofia';

function makeRecipe(overrides?: Partial<RecipeResponse>): RecipeResponse {
  return {
    id: '550e8400-e29b-41d4-a716-446655440010',
    ownerUserId: '550e8400-e29b-41d4-a716-446655440001',
    householdId: null,
    title: 'Żurek Śląski z Kiełbasą',
    sourceType: 'imported',
    sourceUrl: SOURCE_URL,
    sourceAuthor: AUTHOR_NAME,
    sourceAuthorUrl: AUTHOR_URL,
    isPublic: false,
    defaultSlots: [],
    imageUrl: null,
    tags: [],
    activeTimeMinutes: 20,
    totalTimeMinutes: 95,
    baseServings: 2,
    equipment: [],
    note: null,
    unitConversions: {},
    ingredients: [],
    steps: [],
    perPortionMacrosOverride: null,
    cachedPerPortionMacros: null,
    createdAt: '2026-12-06T12:00:00.000Z',
    updatedAt: '2026-12-06T12:00:00.000Z',
    ...overrides,
  };
}

describe('drawAttributionFooter', () => {
  /**
   * Renders the footer into a throwaway PDF and returns the buffer plus the
   * exact strings handed to `doc.text` (spied per test). TTF fonts subset-
   * encode text, so raw-byte grepping cannot see the strings; the spy is the
   * only reliable way to assert footer copy. pdfkit emits no `annotation`
   * events, so link assertions inspect raw bytes instead.
   */
  function render(recipe: RecipeResponse, labels = getPdfLabels('en')) {
    const doc = new PDFDocument({ autoFirstPage: false });
    const textSpy = vi.spyOn(doc, 'text');
    doc.addPage({ margin: PDF_PAGE_MARGIN });

    doc.registerFont(PDF_FONT_REGULAR, join(resolvePdfFontsDir(), 'NotoSans-Regular.ttf'));
    doc.registerFont(PDF_FONT_BOLD, join(resolvePdfFontsDir(), 'NotoSans-Bold.ttf'));
    doc.font(PDF_FONT_REGULAR);

    doc.y = 100;
    const contentWidth = doc.page.width - PDF_PAGE_MARGIN * 2;
    drawAttributionFooter({ doc, labels, contentWidth }, recipe);

    return new Promise<{ pdf: Buffer; textCalls: string[] }>((resolve, reject) => {
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () =>
        resolve({
          pdf: Buffer.concat(chunks),
          textCalls: textSpy.mock.calls.map(call => String(call[0])),
        })
      );
      doc.on('error', reject);
      doc.end();
    });
  }

  function linkAnnotationCount(pdf: Buffer): number {
    return pdf.toString('latin1').split('/Subtype /Link').length - 1;
  }

  it('should draw the imported attribution footer with both source links as clickable annotations', async () => {
    const { pdf, textCalls } = await render(makeRecipe());

    expect(pdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    // Chained chunks, not TextOptions[] — pdfkit would stringify an array
    // into "[object Object]" otherwise.
    expect(pdf.toString('latin1')).not.toContain('[object Object]');

    // Footer copy: bold origin label, author chunk, and the imported notice.
    const labels = getPdfLabels('en');
    expect(textCalls).toContain(labels.originImported);
    expect(textCalls.some(call => call.includes(`${labels.attributionAuthor}: ${AUTHOR_NAME}`))).toBe(true);
    expect(textCalls).toContain(labels.attributionImportedNotice);
    // The source URL is drawn as the clickable attribution line.
    expect(textCalls).toContain(SOURCE_URL);

    // Both links (author URL + source URL) must be real /URI link
    // annotations, not plain text. Each annotation contributes a
    // `/Subtype /Link` entry.
    expect(linkAnnotationCount(pdf)).toBe(2);
    const raw = pdf.toString('latin1');
    expect(raw).toContain(`/URI (${SOURCE_URL})`);
    expect(raw).toContain(`/URI (${AUTHOR_URL})`);
  });

  it('should draw the original-recipe footer with an author link but no source URL', async () => {
    const { pdf, textCalls } = await render(makeRecipe({ sourceType: 'original', sourceUrl: null }));

    const labels = getPdfLabels('en');
    expect(textCalls).toContain(labels.originOriginal);
    expect(textCalls).toContain(labels.attributionOriginalNotice);
    expect(textCalls.some(call => call.includes(`${labels.attributionAuthor}: ${AUTHOR_NAME}`))).toBe(true);

    // No attribution URL is drawn or linked when the recipe is original.
    expect(textCalls).not.toContain(SOURCE_URL);
    expect(linkAnnotationCount(pdf)).toBe(1);
    const raw = pdf.toString('latin1');
    expect(raw).toContain(`/URI (${AUTHOR_URL})`);
    expect(raw).not.toContain(`/URI (${SOURCE_URL})`);
  });

  it('should omit the author chunk when sourceAuthor is missing but keep the source URL link', async () => {
    const { pdf, textCalls } = await render(makeRecipe({ sourceAuthor: null }));

    const labels = getPdfLabels('en');
    expect(textCalls.some(call => call.includes(labels.attributionAuthor))).toBe(false);
    expect(textCalls).toContain(SOURCE_URL);
    expect(linkAnnotationCount(pdf)).toBe(1);
    const raw = pdf.toString('latin1');
    expect(raw).toContain(`/URI (${SOURCE_URL})`);
    expect(raw).not.toContain(`/URI (${AUTHOR_URL})`);
  });

  it('should link the author only when sourceAuthorUrl is present', async () => {
    const { pdf, textCalls } = await render(makeRecipe({ sourceAuthorUrl: null }));

    const labels = getPdfLabels('en');
    // Author name still drawn, but without a hyperlink.
    expect(textCalls.some(call => call.includes(`${labels.attributionAuthor}: ${AUTHOR_NAME}`))).toBe(true);
    expect(linkAnnotationCount(pdf)).toBe(1);
    const raw = pdf.toString('latin1');
    expect(raw).not.toContain(`/URI (${AUTHOR_URL})`);
    expect(raw).toContain(`/URI (${SOURCE_URL})`);
  });
});

describe('drawStepsSection', () => {
  it('should resolve, localize, and scale step ingredient mentions cleanly for PDF export', () => {
    const doc = new PDFDocument({ autoFirstPage: false });
    const textCalls: string[] = [];
    const origText = doc.text.bind(doc);
    vi.spyOn(doc, 'text').mockImplementation((...args: Parameters<typeof doc.text>) => {
      textCalls.push(String(args[0] ?? ''));
      return origText(...args);
    });
    doc.addPage({ margin: PDF_PAGE_MARGIN });
    doc.registerFont(PDF_FONT_REGULAR, join(resolvePdfFontsDir(), 'NotoSans-Regular.ttf'));
    doc.registerFont(PDF_FONT_BOLD, join(resolvePdfFontsDir(), 'NotoSans-Bold.ttf'));
    doc.font(PDF_FONT_REGULAR);

    const recipe = makeRecipe({
      baseServings: 2,
      ingredients: [
        {
          id: 'ing-1',
          customName: 'Onion',
          quantity: 100,
          unit: 'g',
          aisle: 'produce',
          optional: false,
          isStaple: false,
        },
        {
          id: 'ing-2',
          customName: 'Olive oil',
          quantity: 1,
          unit: 'tbsp',
          aisle: 'dry_goods',
          optional: false,
          isStaple: true,
        },
      ],
      steps: [
        {
          id: 'step-1',
          order: 0,
          label: 'Chop',
          stepText: 'Dice @{ing:ing-1|80} and fry in @{ing:ing-2|1}.',
          isBackground: false,
          ingredientIds: ['ing-1', 'ing-2'],
        },
      ],
    });

    const labels = getPdfLabels('pl');
    const contentWidth = doc.page.width - PDF_PAGE_MARGIN * 2;
    drawStepsSection(
      { doc, labels, contentWidth },
      recipe,
      [
        { id: 'ing-1', name: 'Onion', quantity: 100, scaledQuantity: 200, unit: 'g', aisle: 'produce' },
        { id: 'ing-2', name: 'Olive oil', quantity: 1, scaledQuantity: 2, unit: 'tbsp', aisle: 'pantry' },
      ],
      4
    );

    const combined = textCalls.join('');
    expect(combined).toContain('Dice 160 g Onion and fry in 2 łyżka Olive oil.');
    expect(combined).not.toContain('@{ing:');
  });
});
