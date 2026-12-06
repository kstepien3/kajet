import { createParamDecorator, type ExecutionContext, UnauthorizedException } from '@nestjs/common';

import { type AuthenticatedUser, isAuthenticatedUser } from '../types/authenticated-user';

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
  const request = ctx.switchToHttp().getRequest<{ user?: unknown }>();
  if (!isAuthenticatedUser(request.user)) {
    throw new UnauthorizedException('Authenticated user missing from request context');
  }
  return request.user;
});
