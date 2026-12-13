import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const PDF_COLORS = {
  paperBg: '#FAF8F4',
  ink: '#2A231E',
  mutedInk: '#6E6259',
  terracotta: '#C85A32',
  sage: '#3D6B52',
  sageTint: '#EEF4F0',
  amberBg: '#FDF3E1',
  amberBorder: '#D9822B',
  border: '#E6DDD1',
  defaultTint: '#F4EDE2',
} as const;

export const PDF_PAGE_MARGIN = 40;
export const PDF_FONT_REGULAR = 'NotoSans';
export const PDF_FONT_BOLD = 'NotoSansBold';

const PLACEHOLDER_IMAGE_FILENAME = 'recipe-placeholder.jpeg';

let cachedPlaceholderImage: Buffer | null | undefined;

function resolvePdfAssetsSubdir(subdir: string, sentinelFile: string): string | null {
  const candidates = [
    join(__dirname, 'assets', subdir),
    join(__dirname, '..', '..', 'assets', subdir),
    join(__dirname, '..', '..', '..', 'assets', subdir),
    join(process.cwd(), 'apps', 'api', 'src', 'assets', subdir),
  ];
  return candidates.find(dir => existsSync(join(dir, sentinelFile))) ?? null;
}

export function resolvePdfFontsDir(): string {
  const found = resolvePdfAssetsSubdir('fonts', 'NotoSans-Regular.ttf');
  if (!found) {
    throw new Error('Bundled PDF fonts directory not found');
  }
  return found;
}

/**
 * Loads the bundled square recipe placeholder JPEG once and caches it in memory.
 * Returns `null` if the asset cannot be found so the template falls back to its vector glyph.
 */
export function loadPdfPlaceholderImage(): Buffer | null {
  if (cachedPlaceholderImage !== undefined) return cachedPlaceholderImage;

  const imagesDir = resolvePdfAssetsSubdir('images', PLACEHOLDER_IMAGE_FILENAME);
  if (!imagesDir) {
    cachedPlaceholderImage = null;
    return null;
  }

  try {
    cachedPlaceholderImage = readFileSync(join(imagesDir, PLACEHOLDER_IMAGE_FILENAME));
  } catch {
    cachedPlaceholderImage = null;
  }
  return cachedPlaceholderImage;
}

export function formatPdfNumber(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return String(rounded);
}

export function formatTimerDuration(seconds: number, minutesShort: string): string {
  if (seconds < 60) return `${seconds} s`;
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return rem === 0 ? `${mins} ${minutesShort}` : `${mins} ${minutesShort} ${rem} s`;
}
