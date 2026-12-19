import { SESSION_COOKIE_NAME, UNAUTHORIZED_RESPONSE_DESCRIPTION } from '@core/index';
import { type AuthenticatedUser, CurrentUser, JwtAuthGuard } from '@modules/auth';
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

import { CreateMealPlanEntryDto } from './dto/create-meal-plan-entry.dto';
import { MealPlanEntryResponseDto } from './dto/meal-plan-entry-response.dto';
import { MealPlanWeekQueryDto } from './dto/meal-plan-week-query.dto';
import { RepeatDayDto } from './dto/repeat-day.dto';
import { UpdateMealPlanEntryDto } from './dto/update-meal-plan-entry.dto';
import { MealPlansService } from './meal-plans.service';

@ApiTags('meal-plans')
@ApiBearerAuth('user-jwt')
@ApiCookieAuth(SESSION_COOKIE_NAME)
@UseGuards(JwtAuthGuard)
@Controller('meal-plans')
export class MealPlansController {
  readonly #mealPlansService: MealPlansService;

  constructor(mealPlansService: MealPlansService) {
    this.#mealPlansService = mealPlansService;
  }

  @Get()
  @ApiOperation({
    summary: 'List Meal Plan Entries for an ISO week',
    description:
      "Returns the authenticated Member's Meal Plan Entries for the ISO week (Monday-Sunday) containing " +
      'the requested `weekStart`, ordered by plan date then Meal Slot chronology (breakfast, lunch_dinner, supper, ' +
      'snack_other). Each entry exposes derived `entryKind` and personal `computedMacros`: recipe entries scale the ' +
      "recipe's cached per-portion macros by `eatPortions`/`eatUnit`; Compound Meal entries sum their components " +
      '(null only when no component resolves); Quick Kcal entries return their manual per-serving `quickMacros` ' +
      'snapshot as-is. Both are zeroed for `Eating Out` entries and null when macros are unavailable.',
  })
  @ZodResponse({ status: 200, description: 'Entries of the requested ISO week', type: [MealPlanEntryResponseDto] })
  @ApiResponse({ status: 400, description: 'Invalid weekStart query parameter (expected YYYY-MM-DD)' })
  @ApiResponse({ status: 401, description: UNAUTHORIZED_RESPONSE_DESCRIPTION })
  listWeek(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: MealPlanWeekQueryDto
  ): Promise<MealPlanEntryResponseDto[]> {
    return this.#mealPlansService.listWeek(user.id, query);
  }

  @Post()
  @ApiOperation({
    summary: 'Create a Meal Plan Entry',
    description:
      'Creates a recipe-backed, Compound Meal, or Quick Kcal Meal Plan Entry for the authenticated Member with ' +
      'strict XOR across `recipeId`/`components`/`quickMacros` (contract-enforced). Compound Meal components are ' +
      'validated for ownership: every referenced `recipeId`/`productId` must exist and be owned by the Member ' +
      '(404 otherwise). `saveQuickAsProduct: true` atomically snapshots the Quick Kcal macros into a personal ' +
      "Product (`source: 'personal'`, `defaultUnit: 'pcs'`, `gramsPerPiece: 100`, so per-100g === per-serving) " +
      'named after `customLabel` inside the same transaction as the entry; it requires both `quickMacros` and ' +
      '`customLabel` (400 otherwise). A label-only row is accepted as deleted-recipe history.',
  })
  @ZodResponse({ status: 201, description: 'Meal Plan Entry created', type: MealPlanEntryResponseDto })
  @ApiResponse({
    status: 400,
    description:
      'Invalid payload, strict XOR violation, or saveQuickAsProduct without quickMacros/customLabel to snapshot',
  })
  @ApiResponse({ status: 401, description: UNAUTHORIZED_RESPONSE_DESCRIPTION })
  @ApiResponse({
    status: 404,
    description: 'Referenced recipe or component recipe/product not found or not owned by the Member',
  })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateMealPlanEntryDto
  ): Promise<MealPlanEntryResponseDto> {
    return this.#mealPlansService.create(user.id, body);
  }

  @Post('repeat-day')
  @ApiOperation({
    summary: 'Repeat a day onto another date',
    description:
      "Copies the authenticated Member's entries from `sourceDate` to `targetDate` (both YYYY-MM-DD), including " +
      "Compound Meal `components` JSONB. Mode `replace` deletes the target day's entries first, mode `append` " +
      "keeps them. Returns the target day's entries after the operation. Cloned component references that now " +
      'exist under another Member are rejected with 404; references to deleted Recipes/Products stay tolerated ' +
      'as inert history.',
  })
  @ZodResponse({
    status: 200,
    description: 'Target day entries after repeating',
    type: [MealPlanEntryResponseDto],
  })
  @ApiResponse({ status: 400, description: 'Invalid dates, identical source/target dates, or invalid mode' })
  @ApiResponse({ status: 401, description: UNAUTHORIZED_RESPONSE_DESCRIPTION })
  @ApiResponse({
    status: 404,
    description: 'A cloned component references a recipe/product that exists under another Member',
  })
  repeatDay(@CurrentUser() user: AuthenticatedUser, @Body() body: RepeatDayDto): Promise<MealPlanEntryResponseDto[]> {
    return this.#mealPlansService.repeatDay(user.id, body);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update a Meal Plan Entry',
    description:
      'Partially updates an owned Meal Plan Entry (portions, eat unit, Eating Out, slot, plan date, label, a ' +
      'replacement `quickMacros` snapshot for Quick Kcal entries, and — for the inline gram steppers — a ' +
      'replacement `components` array for Compound Meal entries). ' +
      "Ownership-checked (404 for other Members' entries), strict-XOR safe against the stored shape (adding " +
      '`components` or `quickMacros` to a recipe-backed row or vice versa is a 400), and component references are ' +
      'ownership-validated. `saveQuickAsProduct` is create-only (400 on update). ' +
      'Clearing `recipeId` requires a `customLabel` so the row stays a readable deleted-recipe history entry.',
  })
  @ZodResponse({ status: 200, description: 'Meal Plan Entry updated', type: MealPlanEntryResponseDto })
  @ApiResponse({
    status: 400,
    description:
      'Invalid update payload, entry left without any shape or label, the update would mix two entry shapes, or ' +
      'saveQuickAsProduct was passed on update',
  })
  @ApiResponse({ status: 401, description: UNAUTHORIZED_RESPONSE_DESCRIPTION })
  @ApiResponse({
    status: 404,
    description: 'Meal Plan Entry, replacement recipe, or component recipe/product not found',
  })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateMealPlanEntryDto
  ): Promise<MealPlanEntryResponseDto> {
    return this.#mealPlansService.update(user.id, id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete a Meal Plan Entry',
    description: "Permanently deletes an owned Meal Plan Entry (404 for other Members' entries).",
  })
  @ApiResponse({ status: 204, description: 'Meal Plan Entry deleted' })
  @ApiResponse({ status: 400, description: 'Invalid entry UUID' })
  @ApiResponse({ status: 401, description: UNAUTHORIZED_RESPONSE_DESCRIPTION })
  @ApiResponse({ status: 404, description: 'Meal Plan Entry not found' })
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.#mealPlansService.remove(user.id, id);
  }
}
