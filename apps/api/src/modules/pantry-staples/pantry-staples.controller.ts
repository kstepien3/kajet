import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import { SESSION_COOKIE_NAME, UNAUTHORIZED_RESPONSE_DESCRIPTION } from '@core/index';
import { type AuthenticatedUser, CurrentUser, JwtAuthGuard } from '@modules/auth';

import { AddPantryToShoppingListDto } from './dto/add-pantry-to-shopping-list.dto';
import { CreatePantryStapleDto } from './dto/create-pantry-staple.dto';
import { PantryStapleResponseDto } from './dto/pantry-staple-response.dto';
import { PantryStaplesQueryDto } from './dto/pantry-staples-query.dto';
import { UpdatePantryStapleDto } from './dto/update-pantry-staple.dto';
import { PantryStaplesService } from './pantry-staples.service';

const STAPLE_NOT_FOUND_DESCRIPTION = 'Pantry staple not found or not in the active Household';

@ApiTags('pantry-staples')
@ApiBearerAuth('user-jwt')
@ApiCookieAuth(SESSION_COOKIE_NAME)
@UseGuards(JwtAuthGuard)
@Controller('pantry-staples')
export class PantryStaplesController {
  readonly #pantryStaplesService: PantryStaplesService;

  constructor(pantryStaplesService: PantryStaplesService) {
    this.#pantryStaplesService = pantryStaplesService;
  }

  @Get()
  @ApiOperation({
    summary: 'List Pantry Staples',
    description:
      'Returns the active Household\u2019s Pantry Staples ordered by name, with `isOnList`, `onListQuantity`, ' +
      'and `onListUnit` populated from the staple\u2019s unchecked Shopping List rows anchored on `anchorDate`. Deleted staples ' +
      'are never re-seeded here — staples only reappear when a recipe write flags an ingredient as a staple ' +
      'again or the staple is created manually.',
  })
  @ZodResponse({ status: 200, description: 'Household Pantry Staples', type: [PantryStapleResponseDto] })
  @ApiResponse({ status: 400, description: 'Invalid anchorDate query parameter' })
  @ApiResponse({ status: 401, description: UNAUTHORIZED_RESPONSE_DESCRIPTION })
  @ApiResponse({ status: 404, description: 'The Member has no active Household' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PantryStaplesQueryDto
  ): Promise<PantryStapleResponseDto[]> {
    return this.#pantryStaplesService.list(user.id, query);
  }

  @Post()
  @ApiOperation({
    summary: 'Create a Pantry Staple',
    description:
      'Creates a Pantry Staple in the active Household with its default re-add quantity and unit. An optional ' +
      '`productId` may reference the caller\u2019s own Products or the shared catalog (404 otherwise).',
  })
  @ZodResponse({ status: 201, description: 'Pantry Staple created', type: PantryStapleResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid staple payload' })
  @ApiResponse({ status: 401, description: UNAUTHORIZED_RESPONSE_DESCRIPTION })
  @ApiResponse({ status: 404, description: 'No active Household, or the referenced Product is not available' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreatePantryStapleDto
  ): Promise<PantryStapleResponseDto> {
    return this.#pantryStaplesService.create(user.id, body);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update a Pantry Staple',
    description:
      'Partially updates a Household Pantry Staple (name, linked Product, aisle, default quantity/unit). ' +
      'Household-isolated: other Households\u2019 staples 404 without leaking existence.',
  })
  @ZodResponse({ status: 200, description: 'Pantry Staple updated', type: PantryStapleResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid update payload' })
  @ApiResponse({ status: 401, description: UNAUTHORIZED_RESPONSE_DESCRIPTION })
  @ApiResponse({ status: 404, description: STAPLE_NOT_FOUND_DESCRIPTION })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdatePantryStapleDto
  ): Promise<PantryStapleResponseDto> {
    return this.#pantryStaplesService.update(user.id, id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete a Pantry Staple',
    description:
      'Permanently deletes a Household Pantry Staple. Its Shopping List rows keep existing (the foreign key ' +
      'is set null). The staple stays deleted: Shopping List reads never re-seed it.',
  })
  @ApiResponse({ status: 204, description: 'Pantry Staple deleted' })
  @ApiResponse({ status: 400, description: 'Invalid staple UUID' })
  @ApiResponse({ status: 401, description: UNAUTHORIZED_RESPONSE_DESCRIPTION })
  @ApiResponse({ status: 404, description: STAPLE_NOT_FOUND_DESCRIPTION })
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.#pantryStaplesService.remove(user.id, id);
  }

  @Post(':id/add-to-list')
  @ApiOperation({
    summary: 'Add a Pantry Staple to the Shopping List',
    description:
      'One-tap re-add anchored on `anchorDate`: increments the staple\u2019s existing unchecked Shopping List ' +
      'row (linked by `pantryStapleId`, then Product, then lowercase name, with a compatible unit) by the ' +
      'default quantity instead of duplicating it, or inserts a manual item when none matches. Always flags ' +
      'the staple low again and returns its updated on-list state.',
  })
  @ZodResponse({ status: 200, description: 'Pantry Staple after re-adding to the list', type: PantryStapleResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid payload or anchorDate' })
  @ApiResponse({ status: 401, description: UNAUTHORIZED_RESPONSE_DESCRIPTION })
  @ApiResponse({ status: 404, description: STAPLE_NOT_FOUND_DESCRIPTION })
  addToList(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AddPantryToShoppingListDto
  ): Promise<PantryStapleResponseDto> {
    return this.#pantryStaplesService.addToList(user.id, id, body);
  }
}
