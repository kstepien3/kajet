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

import { CreateManualShoppingItemDto } from './dto/create-manual-shopping-item.dto';
import { ShoppingListItemResponseDto } from './dto/shopping-list-item-response.dto';
import { ShoppingListQueryDto } from './dto/shopping-list-query.dto';
import { ShoppingListResponseDto } from './dto/shopping-list-response.dto';
import { UpdateShoppingItemDto } from './dto/update-shopping-item.dto';
import { ShoppingListService } from './shopping-list.service';

const ITEM_NOT_FOUND_DESCRIPTION = 'Shopping List item not found or not in the active Household';

@ApiTags('shopping-list')
@ApiBearerAuth('user-jwt')
@ApiCookieAuth(SESSION_COOKIE_NAME)
@UseGuards(JwtAuthGuard)
@Controller('shopping-list')
export class ShoppingListController {
  readonly #shoppingListService: ShoppingListService;

  constructor(shoppingListService: ShoppingListService) {
    this.#shoppingListService = shoppingListService;
  }

  @Get()
  @ApiOperation({
    summary: 'Get the rolling Shopping List',
    description:
      'Aggregates the active Household\u2019s Meal Plan Entries across the requested rolling `dates[]` window ' +
      '(defaulting to the 7 days starting at `anchorDate`) into Shopping List items: Compound Meal components ' +
      'expand, `tbsp`/`tsp`/`ml` merge into `ml`, Pantry Staple matches are excluded, and manual items are ' +
      'visually merged into matching auto items — and identical manual items into each other — with ' +
      'per-source provenance. Re-aggregation updates quantities without resetting `checked`, checked items ' +
      'are never pruned, and stale unchecked auto items are removed. ' +
      'Unchecked items sort first within each Supermarket Aisle.',
  })
  @ZodResponse({ status: 200, description: 'Rolling Shopping List', type: ShoppingListResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid anchorDate or dates query parameters' })
  @ApiResponse({ status: 401, description: UNAUTHORIZED_RESPONSE_DESCRIPTION })
  @ApiResponse({ status: 404, description: 'The Member has no active Household' })
  get(@CurrentUser() user: AuthenticatedUser, @Query() query: ShoppingListQueryDto): Promise<ShoppingListResponseDto> {
    return this.#shoppingListService.get(user.id, query);
  }

  @Post('items')
  @ApiOperation({
    summary: 'Add a manual Shopping List item',
    description:
      'Creates a manual item anchored on `anchorDate` in the active Household\u2019s Shopping List. Manual items ' +
      'are never touched by planner re-aggregation and can be edited or deleted individually; when their ' +
      'name and unit are compatible with an auto-aggregated item they render merged into it.',
  })
  @ZodResponse({ status: 201, description: 'Manual item created', type: ShoppingListItemResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid manual item payload' })
  @ApiResponse({ status: 401, description: UNAUTHORIZED_RESPONSE_DESCRIPTION })
  @ApiResponse({ status: 404, description: 'The Member has no active Household' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateManualShoppingItemDto
  ): Promise<ShoppingListItemResponseDto> {
    return this.#shoppingListService.createManual(user.id, body);
  }

  @Patch('items/:id')
  @ApiOperation({
    summary: 'Toggle or edit a Shopping List item',
    description:
      'Toggles `checked` on any Household item: checking a Pantry Staple-linked item (by `pantryStapleId`, ' +
      'then Product, then lowercase name) records its last-bought timestamp and clears its low flag; ' +
      'unchecking flags it low again without touching the timestamp. `name`/`quantity`/`unit`/`aisle` edits ' +
      'apply to manual items only (400 on auto-aggregated rows).',
  })
  @ZodResponse({ status: 200, description: 'Shopping List item updated', type: ShoppingListItemResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid payload, or manual-only fields on an auto-aggregated item' })
  @ApiResponse({ status: 401, description: UNAUTHORIZED_RESPONSE_DESCRIPTION })
  @ApiResponse({ status: 404, description: ITEM_NOT_FOUND_DESCRIPTION })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateShoppingItemDto
  ): Promise<ShoppingListItemResponseDto> {
    return this.#shoppingListService.update(user.id, id, body);
  }

  @Delete('items/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete a manual Shopping List item',
    description:
      'Permanently deletes a manual item from the active Household\u2019s Shopping List. Auto-aggregated items ' +
      'are 400 rejections because they re-sync from the Meal Plan on the next read.',
  })
  @ApiResponse({ status: 204, description: 'Manual item deleted' })
  @ApiResponse({ status: 400, description: 'Invalid item UUID, or the item is auto-aggregated' })
  @ApiResponse({ status: 401, description: UNAUTHORIZED_RESPONSE_DESCRIPTION })
  @ApiResponse({ status: 404, description: ITEM_NOT_FOUND_DESCRIPTION })
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.#shoppingListService.remove(user.id, id);
  }
}
