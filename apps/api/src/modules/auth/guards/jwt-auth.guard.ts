import { PrismaService, SESSION_COOKIE_NAME } from '@core/index';
import { type CanActivate, type ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';

import { TokenService } from '../token.service';
import type { AuthenticatedUser } from '../types/authenticated-user';

interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
  cookies: Record<string, unknown>;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  readonly #tokenService: TokenService;
  readonly #prisma: PrismaService;

  constructor(tokenService: TokenService, prisma: PrismaService) {
    this.#tokenService = tokenService;
    this.#prisma = prisma;
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = this.#extractToken(request);
    if (!token) {
      throw new UnauthorizedException('Missing authentication token');
    }

    const payload = this.#tokenService.verifySessionToken(token);
    if (!payload) {
      throw new UnauthorizedException('Invalid or expired authentication token');
    }

    const user = await this.#prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true },
    });
    if (!user) {
      throw new UnauthorizedException('Authenticated Member not found');
    }

    request.user = { id: user.id, email: user.email };
    return true;
  }

  #extractToken(request: AuthenticatedRequest): string | null {
    const authHeader = request.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')) {
      const bearer = authHeader.slice(7).trim();
      if (bearer.length > 0) {
        return bearer;
      }
    }

    const cookieToken = request.cookies?.[SESSION_COOKIE_NAME];
    if (typeof cookieToken === 'string' && cookieToken.trim().length > 0) {
      return cookieToken.trim();
    }

    return null;
  }
}
