import { NotFoundException } from '@nestjs/common';

import {
  EquipmentType,
  Language,
  MealSlot,
  RecipeOriginType,
  RecipeSourcePlatform,
} from '../../generated/prisma/client';
import * as recipePdfImage from './pdf/recipe-pdf.image';
import { RecipePdfService } from './recipe-pdf.service';

const ONE_PIXEL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

const CORRUPT_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const WEBP_HEADER = Buffer.from('524946461800000057454250', 'hex');

describe('RecipePdfService', () => {
  const ownerId = '550e8400-e29b-41d4-a716-446655440001';
  const recipeId = '550e8400-e29b-41d4-a716-446655440010';
  const now = new Date('2026-12-06T12:00:00.000Z');

  function makeRecipeRecord(overrides?: Record<string, unknown>) {
    return {
      id: recipeId,
      ownerUserId: ownerId,
      householdId: null,
      title: 'Żurek Śląski z Kiełbasą',
      sourceType: RecipeOriginType.imported,
      sourceUrl: 'https://kuchnia.example.com/zurek-slaski',
      sourcePlatform: RecipeSourcePlatform.blog,
      sourceName: 'Kuchnia Polska',
      sourceAuthor: 'Zofia Kowalska',
      isPublic: false,
      defaultSlot: MealSlot.lunch_dinner,
      imageUrl: 'https://images.example.com/zurek.png',
      emoji: '🥣',
      bgTint: '#F4F0E8',
      tags: ['#obiad', '#tradycyjne'],
      activeTimeMinutes: 20,
      totalTimeMinutes: 55,
      baseServings: 2,
      equipment: [EquipmentType.pot, EquipmentType.knife_board],
      note: 'Podawać z jajkiem ugotowanym na twardo i świeżym chlebem.',
      unitConversions: {
        yieldLabel: '2 miski',
        gramsPerPortion: 350,
        piecesPerPortion: 1,
      },
      ingredients: [
        {
          id: 'ing-1',
          customName: 'Zakwas żytni',
          quantity: 400,
          unit: 'ml',
          aisle: 'beverages',
          optional: false,
          isStaple: false,
          macrosPer100: { kcal: 45, proteinG: 1.2, carbsG: 9.5, fatG: 0.2 },
        },
        {
          id: 'ing-2',
          customName: 'Majeranek suszony',
          quantity: 1,
          unit: 'tbsp',
          aisle: 'spices',
          optional: false,
          isStaple: true,
          notes: 'Rozetrzeć w dłoniach',
        },
      ],
      steps: [
        {
          id: 'step-2',
          order: 1,
          label: 'Dodaj zakwas',
          instruction: 'Wlej zakwas i gotuj na małym ogniu przez 10 minut.',
          timerSeconds: 600,
          isBackground: true,
          dependsOnStepId: 'step-1',
          ingredientIds: ['ing-1', 'ing-2'],
        },
        {
          id: 'step-1',
          order: 0,
          label: 'Wywar',
          instruction: 'Zagotuj wywar z białą kiełbasą i liściem laurowym.',
          isBackground: false,
          ingredientIds: [],
        },
      ],
      perPortionMacrosOverride: null,
      cachedPerPortionMacros: { kcal: 420, proteinG: 21.5, carbsG: 28, fatG: 24 },
      createdAt: now,
      updatedAt: now,
      ...overrides,
    };
  }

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
    prisma.recipe.findFirst.mockResolvedValueOnce(makeRecipeRecord());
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

  it('should fall back gracefully to bgTint and emoji when downloaded raster bytes are corrupt', async () => {
    const { service, prisma } = setup(CORRUPT_PNG);
    prisma.recipe.findFirst.mockResolvedValueOnce(makeRecipeRecord());

    const result = await service.generateRecipePdf(ownerId, recipeId, {
      lang: 'pl',
      portions: 3,
      unit: 'piece',
    });

    expect(result.buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  });

  it('should use explicit query lang without querying user preferences and render cleanly without photo or macros', async () => {
    const { service, prisma, fetchImageSpy } = setup(null);
    prisma.recipe.findFirst.mockResolvedValueOnce(
      makeRecipeRecord({
        title: 'Simple Toast',
        sourceType: RecipeOriginType.original,
        sourceUrl: null,
        sourcePlatform: null,
        sourceName: null,
        sourceAuthor: null,
        imageUrl: null,
        emoji: null,
        bgTint: null,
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
