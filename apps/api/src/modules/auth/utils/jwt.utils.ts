import { createHmac, timingSafeEqual } from 'node:crypto';

import { z } from 'zod';

export interface JwtClaimsInput {
  sub: string;
  email: string;
}

export interface JwtPayload extends JwtClaimsInput {
  iat: number;
  exp: number;
}

const JwtHeaderSchema = z.object({
  alg: z.literal('HS256'),
  typ: z.literal('JWT'),
});

const JwtPayloadSchema = z.object({
  sub: z.string().uuid(),
  email: z.string().email(),
  iat: z.number().int(),
  exp: z.number().int(),
});

function encodeBase64UrlJson(value: object): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

function decodeBase64UrlJson(segment: string): unknown {
  try {
    const raw = Buffer.from(segment, 'base64url').toString('utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function signSegment(signingInput: string, secret: string): Buffer {
  return createHmac('sha256', secret).update(signingInput).digest();
}

/** Signs a compact HS256 JWT token with `iat` and `exp` claims. */
export function signJwt(claims: JwtClaimsInput, secret: string, expiresInSeconds: number): string {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const headerSegment = encodeBase64UrlJson({ alg: 'HS256', typ: 'JWT' });
  const payloadSegment = encodeBase64UrlJson({
    sub: claims.sub,
    email: claims.email,
    iat: nowSeconds,
    exp: nowSeconds + expiresInSeconds,
  });

  const signingInput = `${headerSegment}.${payloadSegment}`;
  const signatureSegment = signSegment(signingInput, secret).toString('base64url');
  return `${signingInput}.${signatureSegment}`;
}

/** Verifies an HS256 JWT signature and expiration, returning validated claims or null. */
export function verifyJwt(token: string, secret: string): JwtPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }

  const [headerSegment, payloadSegment, signatureSegment] = parts;
  if (!headerSegment || !payloadSegment || !signatureSegment) {
    return null;
  }

  const parsedHeader = JwtHeaderSchema.safeParse(decodeBase64UrlJson(headerSegment));
  if (!parsedHeader.success) {
    return null;
  }

  const expectedSig = signSegment(`${headerSegment}.${payloadSegment}`, secret);
  let actualSig: Buffer;
  try {
    actualSig = Buffer.from(signatureSegment, 'base64url');
  } catch {
    return null;
  }

  if (expectedSig.length !== actualSig.length || !timingSafeEqual(expectedSig, actualSig)) {
    return null;
  }

  const parsedPayload = JwtPayloadSchema.safeParse(decodeBase64UrlJson(payloadSegment));
  if (!parsedPayload.success) {
    return null;
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (parsedPayload.data.exp <= nowSeconds) {
    return null;
  }

  return parsedPayload.data;
}
