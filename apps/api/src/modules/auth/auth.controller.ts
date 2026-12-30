import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { CookieOptions, Request, Response } from 'express';
import { ZodResponse } from 'nestjs-zod';

import { SESSION_COOKIE_NAME, UNAUTHORIZED_RESPONSE_DESCRIPTION } from '@core/index';

import { UserProfileDto } from '../users/dto/user-profile.dto';
import { AuthService } from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { AuthSessionDto } from './dto/auth-session.dto';
import { LoginDto } from './dto/login.dto';
import { LogoutResponseDto } from './dto/logout-response.dto';
import { RegisterDto } from './dto/register.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { TokenService } from './token.service';
import type { AuthenticatedUser } from './types/authenticated-user';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  readonly #authService: AuthService;
  readonly #tokenService: TokenService;

  constructor(authService: AuthService, tokenService: TokenService) {
    this.#authService = authService;
    this.#tokenService = tokenService;
  }

  @Post('register')
  @ApiOperation({
    summary: 'Register a new Member',
    description:
      'Creates a Member with scrypt password hashing, atomically provisions a personal 1-member owner ' +
      'Household, assigns activeHouseholdId, sets an HTTP-only session cookie, and returns a Bearer JWT session.',
  })
  @ZodResponse({ status: 201, description: 'Member registered and signed in', type: AuthSessionDto })
  @ApiResponse({ status: 400, description: 'Invalid registration payload' })
  @ApiResponse({ status: 409, description: 'Email address is already registered' })
  async register(
    @Body() body: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ): Promise<AuthSessionDto> {
    const session = await this.#authService.register(body);
    this.#setSessionCookie(req, res, session.accessToken);
    return session;
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Sign in with email and password',
    description:
      'Validates credentials in constant time, sets an HTTP-only session cookie, and returns a Bearer JWT session.',
  })
  @ZodResponse({ status: 200, description: 'Member authenticated', type: AuthSessionDto })
  @ApiResponse({ status: 400, description: 'Invalid login payload' })
  @ApiResponse({ status: 401, description: 'Invalid email or password' })
  async login(
    @Body() body: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ): Promise<AuthSessionDto> {
    const session = await this.#authService.login(body);
    this.#setSessionCookie(req, res, session.accessToken);
    return session;
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Sign out current Member',
    description: 'Clears the HTTP-only session cookie.',
  })
  @ZodResponse({ status: 200, description: 'Session cookie cleared', type: LogoutResponseDto })
  logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): LogoutResponseDto {
    res.clearCookie(SESSION_COOKIE_NAME, this.#baseCookieOptions(req));
    return { message: 'Logged out' };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('user-jwt')
  @ApiCookieAuth(SESSION_COOKIE_NAME)
  @ApiOperation({
    summary: 'Get authenticated Member session',
    description: 'Returns the currently authenticated Member and active Household summary.',
  })
  @ZodResponse({ status: 200, description: 'Authenticated Member', type: UserProfileDto })
  @ApiResponse({ status: 401, description: UNAUTHORIZED_RESPONSE_DESCRIPTION })
  getMe(@CurrentUser() user: AuthenticatedUser): Promise<UserProfileDto> {
    return this.#authService.getSessionUser(user.id);
  }

  #baseCookieOptions(req: Request): CookieOptions {
    return {
      httpOnly: true,
      secure: req.secure,
      sameSite: 'lax',
      path: '/',
    };
  }

  #setSessionCookie(req: Request, res: Response, accessToken: string): void {
    res.cookie(SESSION_COOKIE_NAME, accessToken, {
      ...this.#baseCookieOptions(req),
      maxAge: this.#tokenService.getSessionMaxAgeMs(),
    });
  }
}
