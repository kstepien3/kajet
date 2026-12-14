import { NotFoundException } from '@nestjs/common';

import { Language, RecipeOriginType } from '../../generated/prisma/client';
import * as recipePdfImage from './pdf/recipe-pdf.image';
import { RecipePdfService } from './recipe-pdf.service';
import { makeRecipeRecord, OWNER_ID, RECIPE_ID } from './test-fixtures';

const ONE_PIXEL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

const CORRUPT_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const WEBP_HEADER = Buffer.from('524946461800000057454250', 'hex');

describe('RecipePdfService', () => {
  const ownerId = OWNER_ID;
  const recipeId = RECIPE_ID;

  function setup(imageBuffer: Buffer | null = null) {
    const prisma = {
      recipe: {
        findFirst: vi.fn(),
      },
      user: {
        findUnique: vi.fn(),
      },
    };
    const fetchImageSpy = vi.spyOn(recipePdfImage, 'fetchSafeRecipeImage').mockResolvedValue(imageBuffer);
    const service = new RecipePdfService(prisma as never);
    return { service, prisma, fetchImageSpy };
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should throw NotFoundException when recipe does not exist or belongs to another user', async () => {
    const { service, prisma } = setup();
    prisma.recipe.findFirst.mockResolvedValueOnce(null);

    await expect(service.generateRecipePdf(ownerId, recipeId, {})).rejects.toThrow(NotFoundException);
    expect(prisma.recipe.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: recipeId, ownerUserId: ownerId },
      })
    );
  });

  it('should default portions, unit, and lang from recipe and Member profile when query params are omitted', async () => {
    const { service, prisma, fetchImageSpy } = setup(ONE_PIXEL_PNG);
    prisma.recipe.findFirst.mockResolvedValueOnce(makeRecipeRecord('imported'));
    prisma.user.findUnique.mockResolvedValueOnce({ language: Language.pl });

    const result = await service.generateRecipePdf(ownerId, recipeId, {});

    expect(fetchImageSpy).toHaveBeenCalledWith('https://images.example.com/zurek.png');
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: ownerId },
      select: { language: true },
    });
    expect(result.filename).toBe('zurek-slaski-z-kielbasa.pdf');
    expect(result.buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(result.buffer.length).toBeGreaterThan(5000);
  });

  it('should fall back gracefully to the bundled placeholder photo when downloaded raster bytes are corrupt', async () => {
    const { service, prisma } = setup(CORRUPT_PNG);
    prisma.recipe.findFirst.mockResolvedValueOnce(makeRecipeRecord('imported'));

    const result = await service.generateRecipePdf(ownerId, recipeId, {
      lang: 'pl',
      portions: 3,
      unit: 'piece',
    });

    expect(result.buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(result.buffer.toString('latin1')).toContain('/DCTDecode');
  });

  it('should use explicit query lang without querying user preferences and embed placeholder photo when imageUrl is missing', async () => {
    const { service, prisma, fetchImageSpy } = setup(null);
    prisma.recipe.findFirst.mockResolvedValueOnce(
      makeRecipeRecord('imported', {
        title: 'Simple Toast',
        sourceType: RecipeOriginType.original,
        sourceUrl: null,
        sourceAuthor: null,
        sourceAuthorUrl: null,
        imageUrl: null,
        tags: [],
        equipment: [],
        note: null,
        cachedPerPortionMacros: null,
      })
    );

    const result = await service.generateRecipePdf(ownerId, recipeId, {
      lang: 'en',
      portions: 1,
      unit: 'portion',
    });

    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(fetchImageSpy).not.toHaveBeenCalled();
    expect(result.filename).toBe('simple-toast.pdf');
    expect(result.buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(result.buffer.toString('latin1')).toContain('/DCTDecode');
  });

  it('should block non-HTTPS, localhost, bracketed IPv6, and private IP URLs in fetchSafeRecipeImage', async () => {
    await expect(recipePdfImage.fetchSafeRecipeImage('http://example.com/photo.jpg')).resolves.toBeNull();
    await expect(recipePdfImage.fetchSafeRecipeImage('https://localhost/photo.jpg')).resolves.toBeNull();
    await expect(recipePdfImage.fetchSafeRecipeImage('https://[::1]/photo.jpg')).resolves.toBeNull();
    await expect(recipePdfImage.fetchSafeRecipeImage('https://127.0.0.1/photo.jpg')).resolves.toBeNull();
    await expect(recipePdfImage.fetchSafeRecipeImage('https://169.254.169.254/latest/meta-data')).resolves.toBeNull();
    await expect(recipePdfImage.fetchSafeRecipeImage('https://192.168.1.10/photo.png')).resolves.toBeNull();
    await expect(recipePdfImage.fetchSafeRecipeImage('not-a-url')).resolves.toBeNull();
  });

  it('should reject WebP images, oversized payloads, and fetch timeouts in fetchSafeRecipeImage', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');

    fetchMock.mockResolvedValueOnce(
      new Response(WEBP_HEADER, {
        status: 200,
        headers: { 'content-type': 'image/webp' },
      })
    );
    await expect(recipePdfImage.fetchSafeRecipeImage('https://93.184.216.34/photo.webp')).resolves.toBeNull();

    fetchMock.mockResolvedValueOnce(
      new Response(ONE_PIXEL_PNG, {
        status: 200,
        headers: { 'content-length': String(3 * 1024 * 1024) },
      })
    );
    await expect(recipePdfImage.fetchSafeRecipeImage('https://93.184.216.34/huge.png')).resolves.toBeNull();

    fetchMock.mockRejectedValueOnce(new DOMException('Timed out', 'TimeoutError'));
    await expect(recipePdfImage.fetchSafeRecipeImage('https://93.184.216.34/slow.png')).resolves.toBeNull();
  });
});
