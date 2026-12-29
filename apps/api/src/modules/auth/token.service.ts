import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { type EnvConfig, parseJwtExpiresInSeconds, resolveJwtSecret } from '@core/index';

import { type JwtClaimsInput, type JwtPayload, signJwt, verifyJwt } from './utils/jwt.utils';

@Injectable()
export class TokenService {
  readonly #secret: string;
  readonly #expiresInSeconds: number;

  constructor(configService: ConfigService<EnvConfig, true>) {
    this.#secret = resolveJwtSecret({
      edition: configService.get('KAJET_EDITION', { infer: true }),
      jwtSecret: configService.get('JWT_SECRET', { infer: true }),
      jwtSecretPath: configService.get('JWT_SECRET_PATH', { infer: true }),
    });
    this.#expiresInSeconds = parseJwtExpiresInSeconds(configService.get('JWT_EXPIRES_IN', { infer: true }));
  }

  signSessionToken(claims: JwtClaimsInput): string {
    return signJwt(claims, this.#secret, this.#expiresInSeconds);
  }

  verifySessionToken(token: string): JwtPayload | null {
    return verifyJwt(token, this.#secret);
  }

  getSessionMaxAgeMs(): number {
    return this.#expiresInSeconds * 1000;
  }
}
