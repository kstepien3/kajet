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

import { ApplySuggestedDayDto } from './dto/apply-suggested-day.dto';
import { CreateMealPlanEntryDto } from './dto/create-meal-plan-entry.dto';
import { LighterSwapQueryDto } from './dto/lighter-swap-query.dto';
import { LighterSwapResponseDto } from './dto/lighter-swap-response.dto';
import { MealPlanEntryResponseDto } from './dto/meal-plan-entry-response.dto';
import { MealPlanWeekQueryDto } from './dto/meal-plan-week-query.dto';
import { RepeatDayDto } from './dto/repeat-day.dto';
import { SlotSuggestionQueryDto } from './dto/slot-suggestion-query.dto';
import { SlotSuggestionResponseDto } from './dto/slot-suggestion-response.dto';
import { SuggestDayRequestDto } from './dto/suggest-day-request.dto';
import { SuggestDayResponseDto } from './dto/suggest-day-response.dto';
import { UpdateMealPlanEntryDto } from './dto/update-meal-plan-entry.dto';
import { MealPlansSuggestionsService } from './meal-plans-suggestions.service';
import { MealPlansService } from './meal-plans.service';

@ApiTags('meal-plans')
@ApiBearerAuth('user-jwt')
@ApiCookieAuth(SESSION_COOKIE_NAME)
@UseGuards(JwtAuthGuard)
@Controller('meal-plans')
export class MealPlansController {
  readonly #mealPlansService: MealPlansService;
  readonly #suggestionsService: MealPlansSuggestionsService;

  constructor(mealPlansService: MealPlansService, suggestionsService: MealPlansSuggestionsService) {
    this.#mealPlansService = mealPlansService;
    this.#suggestionsService = suggestionsService;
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

  @Get('suggestions/slot')
  @ApiOperation({
    summary: 'Suggest Recipes for a Meal Slot',
    description:
      "Ranks the authenticated Member's owned Recipes for one Meal Slot on a plan date: `defaultSlots` matches " +
      'first, falling back to all owned Recipes (flagged `usedFallback`) when fewer than 3 match. Recipes already ' +
      'planned on the suggested day rank last, recipes planned in the previous 3 days rank ahead of those, and the ' +
      'optional `seed` reshuffles ties deterministically (the Shuffle button).',
  })
  @ZodResponse({ status: 200, description: 'Ranked Slot Suggestions', type: SlotSuggestionResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid date, slot, limit, or seed query parameters' })
  @ApiResponse({ status: 401, description: UNAUTHORIZED_RESPONSE_DESCRIPTION })
  suggestForSlot(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: SlotSuggestionQueryDto
  ): Promise<SlotSuggestionResponseDto> {
    return this.#suggestionsService.suggestForSlot(user.id, query);
  }

  @Get('suggestions/lighter')
  @ApiOperation({
    summary: 'Suggest Lighter Alternatives for a Meal Plan Entry',
    description:
      'Ranks strictly lighter alternatives for one owned recipe-backed Meal Plan Entry: a `self_reduction` ' +
      "candidate (`eatPortions: 1`, `eatUnit: 'portion'`) when the entry's eat multiplier is above 1, plus owned " +
      "recipes with cached macros strictly below the entry's current kcal. Includes the day's kcal totals and " +
      "the Member's daily kcal goal (null in Simple Mode or when unset) with a per-candidate goal-fit flag. " +
      'Eating Out, Compound Meal, Quick Kcal, deleted-recipe, and null-macro targets are 400 rejections.',
  })
  @ZodResponse({ status: 200, description: 'Lighter Swap candidates for the entry', type: LighterSwapResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid entryId, or the target is not a swappable recipe entry' })
  @ApiResponse({ status: 401, description: UNAUTHORIZED_RESPONSE_DESCRIPTION })
  @ApiResponse({ status: 404, description: 'Meal Plan Entry not found or not owned by the Member' })
  suggestLighterSwap(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: LighterSwapQueryDto
  ): Promise<LighterSwapResponseDto> {
    return this.#suggestionsService.suggestLighterSwap(user.id, query);
  }

  @Post('suggestions/day')
  @ApiOperation({
    summary: 'Preview a Suggested Day',
    description:
      'Builds a whole-day suggestion preview for the authenticated Member: mode `replace` evaluates all four ' +
      'canonical Meal Slots, mode `fill_empty` only the slots not already occupied. Picks are tailored to the ' +
      "Member's daily kcal goal in Macro Mode (null goals in Simple Mode or when unset) and to the remaining " +
      'budget for `fill_empty`, with no same-day duplicates and 3-day variety. Every pick defaults to ' +
      "`cookPortions = roundToHalfStep(baseServings)`, `eatPortions: 1`, `eatUnit: 'portion'`. Preview only — " +
      'nothing is written until the apply endpoint.',
  })
  @ZodResponse({ status: 200, description: 'Suggested day preview', type: SuggestDayResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid planDate, mode, or seed payload' })
  @ApiResponse({ status: 401, description: UNAUTHORIZED_RESPONSE_DESCRIPTION })
  suggestDay(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: SuggestDayRequestDto
  ): Promise<SuggestDayResponseDto> {
    return this.#suggestionsService.suggestDay(user.id, body);
  }

  @Post('suggestions/day/apply')
  @ApiOperation({
    summary: 'Apply a Suggested Day Preview',
    description:
      'Persists a previewed `{ slot, recipeId }[]` pick list in a single Prisma transaction: ownership of every ' +
      '`recipeId` is verified first (404 for missing or foreign recipes, aborting the whole apply with nothing ' +
      'written), stored rows use server-computed `cookPortions = roundToHalfStep(recipe.baseServings)` with ' +
      "`eatPortions: 1`, `eatUnit: 'portion'`, and `eatingOut: false`. Mode `replace` deletes the plan date's " +
      'existing entries before inserting the picks; mode `fill_empty` re-checks inside the transaction and skips ' +
      "any slot that became occupied concurrently. Returns the resulting day's entries.",
  })
  @ZodResponse({
    status: 200,
    description: "The plan date's entries after applying",
    type: [MealPlanEntryResponseDto],
  })
  @ApiResponse({ status: 400, description: 'Invalid payload, empty picks, or duplicate slots' })
  @ApiResponse({ status: 401, description: UNAUTHORIZED_RESPONSE_DESCRIPTION })
  @ApiResponse({
    status: 404,
    description: 'A picked recipe does not exist or is not owned by the Member',
  })
  applySuggestedDay(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: ApplySuggestedDayDto
  ): Promise<MealPlanEntryResponseDto[]> {
    return this.#suggestionsService.applySuggestedDay(user.id, body);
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
      'Clearing `recipeId` requires a `customLabel` so the row stays a readable deleted-recipe history entry. ' +
      'A Compound Meal can be swapped to a Recipe with `{ recipeId, components: null, customLabel: null }`, ' +
      'clearing both fields while the strict entry-shape XOR stays intact.',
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
