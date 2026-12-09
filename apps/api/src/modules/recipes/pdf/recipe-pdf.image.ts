import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

const IMAGE_FETCH_TIMEOUT_MS = 2000;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some(part => !Number.isInteger(part) || part < 0 || part > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === undefined || b === undefined) return true;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateIpv6(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === '::' || normalized === '::1') return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
  if (normalized.startsWith('fe8') || normalized.startsWith('fe9')) return true;
  if (normalized.startsWith('fea') || normalized.startsWith('feb')) return true;
  if (normalized.startsWith('::ffff:')) {
    return isPrivateIpv4(normalized.slice('::ffff:'.length));
  }
  return false;
}

function isPrivateIpAddress(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) return isPrivateIpv4(ip);
  if (version === 6) return isPrivateIpv6(ip);
  return true;
}

function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return (
    lower === 'localhost' || lower.endsWith('.localhost') || lower.endsWith('.local') || lower.endsWith('.internal')
  );
}

function isSupportedRasterImage(buffer: Buffer): boolean {
  if (buffer.length < 8) return false;
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng =
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;
  return isJpeg || isPng;
}

async function readBoundedBody(response: Response): Promise<Buffer | null> {
  const contentLengthHeader = response.headers.get('content-length');
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (!Number.isFinite(declaredLength) || declaredLength > MAX_IMAGE_BYTES) return null;
  }

  if (!response.body) return null;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;

    totalBytes += value.byteLength;
    if (totalBytes > MAX_IMAGE_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }

  return Buffer.concat(chunks, totalBytes);
}

/**
 * Fetches an external recipe photo for PDFKit embedding with strict SSRF,
 * HTTPS-only, 2s timeout, 2MB size, and JPEG/PNG magic-byte guards.
 * Returns `null` on any failure or unsupported format (e.g. WebP) so the
 * template gracefully falls back to the bundled recipe placeholder photo.
 */
export async function fetchSafeRecipeImage(imageUrl: string): Promise<Buffer | null> {
  let parsed: URL;
  try {
    parsed = new URL(imageUrl);
  } catch {
    return null;
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, '');
  if (parsed.protocol !== 'https:' || isBlockedHostname(hostname)) {
    return null;
  }

  if (isIP(hostname) !== 0 && isPrivateIpAddress(hostname)) {
    return null;
  }

  try {
    const records = await lookup(hostname, { all: true });
    if (records.length === 0 || records.some(entry => isPrivateIpAddress(entry.address))) {
      return null;
    }

    const response = await fetch(parsed.toString(), {
      signal: AbortSignal.timeout(IMAGE_FETCH_TIMEOUT_MS),
      redirect: 'error',
    });
    if (!response.ok) return null;

    const buffer = await readBoundedBody(response);
    if (!buffer || !isSupportedRasterImage(buffer)) return null;
    return buffer;
  } catch {
    return null;
  }
}
