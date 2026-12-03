import { SESSION_COOKIE_NAME } from '@core/index';
import { type AuthenticatedUser, CurrentUser, JwtAuthGuard } from '@modules/auth';
import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import { UpdateUserPreferencesDto } from './dto/update-user-preferences.dto';
import { UserProfileDto } from './dto/user-profile.dto';
import { UsersService } from './users.service';

@ApiTags('users')
@ApiBearerAuth('user-jwt')
@ApiCookieAuth(SESSION_COOKIE_NAME)
@UseGuards(JwtAuthGuard)
@Controller('users')
export class UsersController {
  readonly #usersService: UsersService;

  constructor(usersService: UsersService) {
    this.#usersService = usersService;
  }

  @Get('me')
  @ApiOperation({
    summary: 'Get current Member details',
    description:
      'Returns the authenticated Member details, Simple/Macro Mode preference, daily macro goals, ' +
      'and active Household summary without password credentials.',
  })
  @ZodResponse({ status: 200, description: 'Member details retrieved', type: UserProfileDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid authentication token' })
  @ApiResponse({ status: 404, description: 'Member not found' })
  getMe(@CurrentUser() user: AuthenticatedUser): Promise<UserProfileDto> {
    return this.#usersService.getProfile(user.id);
  }

  @Patch('me')
  @ApiOperation({
    summary: 'Update current Member preferences',
    description:
      'Updates displayName (recomputing initials), language (en/pl), unitSystem (metric/imperial), ' +
      'appMode (simple/macro), and daily macro goals for the authenticated Member.',
  })
  @ZodResponse({ status: 200, description: 'Member preferences updated', type: UserProfileDto })
  @ApiResponse({ status: 400, description: 'Invalid preference payload' })
  @ApiResponse({ status: 401, description: 'Missing or invalid authentication token' })
  @ApiResponse({ status: 404, description: 'Member not found' })
  updateMe(@CurrentUser() user: AuthenticatedUser, @Body() body: UpdateUserPreferencesDto): Promise<UserProfileDto> {
    return this.#usersService.updatePreferences(user.id, body);
  }
}
