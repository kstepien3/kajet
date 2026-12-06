import { existsSync } from 'node:fs';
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
export const PDF_FONT_EMOJI = 'NotoEmoji';

export function resolvePdfFontsDir(): string {
  const candidates = [
    join(__dirname, 'assets', 'fonts'),
    join(__dirname, '..', '..', 'assets', 'fonts'),
    join(__dirname, '..', '..', '..', 'assets', 'fonts'),
    join(process.cwd(), 'apps', 'api', 'src', 'assets', 'fonts'),
  ];
  const found = candidates.find(dir => existsSync(join(dir, 'NotoSans-Regular.ttf')));
  if (!found) {
    throw new Error('Bundled PDF fonts directory not found');
  }
  return found;
}

export function sanitizeHexColor(value: string | null): string {
  if (!value) return PDF_COLORS.defaultTint;
  return /^#[\da-f]{6}$/i.test(value.trim()) ? value.trim() : PDF_COLORS.defaultTint;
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
