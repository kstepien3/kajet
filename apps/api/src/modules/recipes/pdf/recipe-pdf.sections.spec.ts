import { join } from 'node:path';

import type { RecipeResponse } from '@kajet/shared-contracts';
import PDFDocument from 'pdfkit';

import { getPdfLabels } from './recipe-pdf.i18n';
import { drawAttributionFooter } from './recipe-pdf.sections';
import {
  PDF_FONT_BOLD,
  PDF_FONT_EMOJI,
  PDF_FONT_REGULAR,
  PDF_PAGE_MARGIN,
  resolvePdfFontsDir,
} from './recipe-pdf.styles';

describe('drawAttributionFooter', () => {
  function makeRecipe(overrides?: Partial<RecipeResponse>): RecipeResponse {
    return {
      id: '550e8400-e29b-41d4-a716-446655440010',
      title: 'Żurek Śląski z Kiełbasą',
      description: null,
      servings: 2,
      prepTimeSeconds: null,
      cookTimeSeconds: null,
      sourceType: 'imported',
      sourceUrl: 'https://kuchnia.example.com/zurek-slaski',
      sourceAuthor: 'Zofia Kowalska',
      sourceAuthorUrl: 'https://kuchnia.example.com/zofia',
      ingredients: [],
      steps: [],
      householdId: null,
      ownerUserId: '550e8400-e29b-41d4-a716-446655440001',
      createdAt: '2026-12-06T12:00:00.000Z',
      updatedAt: '2026-12-06T12:00:00.000Z',
      ...overrides,
    } as unknown as RecipeResponse;
  }

  async function render(recipe: RecipeResponse): Promise<Buffer> {
    const doc = new PDFDocument({ size: 'A4' });
    const fontsDir = resolvePdfFontsDir();
    doc.registerFont(PDF_FONT_REGULAR, join(fontsDir, 'NotoSans-Regular.ttf'));
    doc.registerFont(PDF_FONT_BOLD, join(fontsDir, 'NotoSans-Bold.ttf'));
    doc.registerFont(PDF_FONT_EMOJI, join(fontsDir, 'NotoEmoji-Regular.ttf'));

    const chunks: Buffer[] = [];
    doc.on('data', chunk => chunks.push(chunk as Buffer));

    const ended = new Promise<void>(resolve => doc.once('end', resolve));

    doc.y = 100;
    drawAttributionFooter(
      {
        doc,
        labels: getPdfLabels('en'),
        contentWidth: doc.page.width - PDF_PAGE_MARGIN * 2,
      },
      recipe
    );
    doc.end();

    await ended;
    return Buffer.concat(chunks);
  }

  it('should render imported footer with linked author and source url', async () => {
    const pdf = await render(makeRecipe());

    expect(pdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(pdf.length).toBeGreaterThan(0);
    expect(pdf.toString('latin1')).not.toContain('[object Object]');
  });

  it('should render imported footer without author or source url', async () => {
    const pdf = await render(makeRecipe({ sourceUrl: null, sourceAuthor: null, sourceAuthorUrl: null }));

    expect(pdf.toString('latin1')).not.toContain('[object Object]');
  });

  it('should render original footer with linked author', async () => {
    const pdf = await render(makeRecipe({ sourceType: 'original', sourceUrl: null }));

    expect(pdf.toString('latin1')).not.toContain('[object Object]');
  });

  it('should render original footer without author', async () => {
    const pdf = await render(
      makeRecipe({
        sourceType: 'original',
        sourceUrl: null,
        sourceAuthor: null,
        sourceAuthorUrl: null,
      })
    );

    expect(pdf.toString('latin1')).not.toContain('[object Object]');
  });
});
