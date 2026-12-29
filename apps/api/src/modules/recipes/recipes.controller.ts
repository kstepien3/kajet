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
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiProduces, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ZodResponse } from 'nestjs-zod';

import { SESSION_COOKIE_NAME, UNAUTHORIZED_RESPONSE_DESCRIPTION } from '@core/index';
import { type AuthenticatedUser, CurrentUser, JwtAuthGuard } from '@modules/auth';

import { CreateRecipeDto } from './dto/create-recipe.dto';
import { RecipeListQueryDto } from './dto/recipe-list-query.dto';
import { RecipePdfQueryDto } from './dto/recipe-pdf-query.dto';
import { RecipeResponseDto } from './dto/recipe-response.dto';
import { UpdateRecipeDto } from './dto/update-recipe.dto';
import { RecipePdfService } from './recipe-pdf.service';
import { RecipesService } from './recipes.service';

const RECIPE_NOT_FOUND_DESCRIPTION = 'Recipe not found';

@ApiTags('recipes')
@ApiBearerAuth('user-jwt')
@ApiCookieAuth(SESSION_COOKIE_NAME)
@UseGuards(JwtAuthGuard)
@Controller('recipes')
export class RecipesController {
  readonly #recipesService: RecipesService;
  readonly #recipePdfService: RecipePdfService;

  constructor(recipesService: RecipesService, recipePdfService: RecipePdfService) {
    this.#recipesService = recipesService;
    this.#recipePdfService = recipePdfService;
  }

  @Get()
  @ApiOperation({
    summary: 'List Member recipes',
    description:
      'Returns all recipes owned by the authenticated Member, optionally filtered by search term ' +
      '(title, ingredient name, or tag), default MealSlot, and exact tag.',
  })
  @ZodResponse({ status: 200, description: 'List of owned recipes', type: [RecipeResponseDto] })
  @ApiResponse({ status: 400, description: 'Invalid filter query parameters' })
  @ApiResponse({ status: 401, description: UNAUTHORIZED_RESPONSE_DESCRIPTION })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: RecipeListQueryDto): Promise<RecipeResponseDto[]> {
    return this.#recipesService.list(user.id, query);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get recipe by ID',
    description: 'Returns a single recipe scoped strictly to the authenticated owner.',
  })
  @ZodResponse({ status: 200, description: 'Recipe details', type: RecipeResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid recipe UUID' })
  @ApiResponse({ status: 401, description: UNAUTHORIZED_RESPONSE_DESCRIPTION })
  @ApiResponse({ status: 404, description: RECIPE_NOT_FOUND_DESCRIPTION })
  getById(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string): Promise<RecipeResponseDto> {
    return this.#recipesService.getById(user.id, id);
  }

  @Get(':id/pdf')
  @ApiOperation({
    summary: 'Export recipe as PDF card',
    description:
      'Generates a warm-paper "Kartka z Kajetu" PDF for an owned recipe, scaled to optional portions/unit, ' +
      'localized in en or pl, including macros when available and ADR-0002 source/author attribution.',
  })
  @ApiProduces('application/pdf')
  @ApiResponse({ status: 200, description: 'Generated recipe PDF document' })
  @ApiResponse({ status: 400, description: 'Invalid recipe UUID or PDF query parameters' })
  @ApiResponse({ status: 401, description: UNAUTHORIZED_RESPONSE_DESCRIPTION })
  @ApiResponse({ status: 404, description: RECIPE_NOT_FOUND_DESCRIPTION })
  async getPdf(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: RecipePdfQueryDto,
    @Res({ passthrough: true }) res: Response
  ): Promise<StreamableFile> {
    const { buffer, filename } = await this.#recipePdfService.generateRecipePdf(user.id, id, query);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return new StreamableFile(buffer);
  }

  @Post()
  @ApiOperation({
    summary: 'Create a recipe',
    description:
      'Creates a user-owned recipe, computes cachedPerPortionMacros (preferring perPortionMacrosOverride), ' +
      'and enforces ADR-0002 privacy on imported recipes.',
  })
  @ZodResponse({ status: 201, description: 'Recipe created', type: RecipeResponseDto })
  @ApiResponse({
    status: 400,
    description:
      'Invalid recipe payload or ADR-0002 privacy violation; domain rejections carry a machine-readable `code` from RECIPE_ERROR_CODES (@kajet/shared-contracts), e.g. IMPORTED_RECIPE_PRIVATE',
  })
  @ApiResponse({ status: 401, description: UNAUTHORIZED_RESPONSE_DESCRIPTION })
  create(@CurrentUser() user: AuthenticatedUser, @Body() body: CreateRecipeDto): Promise<RecipeResponseDto> {
    return this.#recipesService.create(user.id, body);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update a recipe',
    description:
      'Updates an owned recipe, recomputes cachedPerPortionMacros, and enforces ADR-0002 privacy ' +
      'and time/step integrity across partial updates.',
  })
  @ZodResponse({ status: 200, description: 'Recipe updated', type: RecipeResponseDto })
  @ApiResponse({
    status: 400,
    description:
      'Invalid recipe update payload or invariant violation; domain rejections carry a machine-readable `code` from RECIPE_ERROR_CODES (@kajet/shared-contracts), e.g. TOTAL_TIME_BELOW_ACTIVE',
  })
  @ApiResponse({ status: 401, description: UNAUTHORIZED_RESPONSE_DESCRIPTION })
  @ApiResponse({ status: 404, description: RECIPE_NOT_FOUND_DESCRIPTION })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateRecipeDto
  ): Promise<RecipeResponseDto> {
    return this.#recipesService.update(user.id, id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete a recipe',
    description: 'Permanently deletes an owned recipe.',
  })
  @ApiResponse({ status: 204, description: 'Recipe deleted' })
  @ApiResponse({ status: 400, description: 'Invalid recipe UUID' })
  @ApiResponse({ status: 401, description: UNAUTHORIZED_RESPONSE_DESCRIPTION })
  @ApiResponse({ status: 404, description: RECIPE_NOT_FOUND_DESCRIPTION })
  delete(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.#recipesService.delete(user.id, id);
  }
}
