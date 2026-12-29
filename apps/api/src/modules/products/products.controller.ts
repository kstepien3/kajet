import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import { SESSION_COOKIE_NAME, UNAUTHORIZED_RESPONSE_DESCRIPTION } from '@core/index';
import { type AuthenticatedUser, CurrentUser, JwtAuthGuard } from '@modules/auth';

import { CreatePersonalProductDto } from './dto/create-personal-product.dto';
import { ProductQueryDto } from './dto/product-query.dto';
import { ProductResponseDto } from './dto/product-response.dto';
import { ProductsService } from './products.service';

const PRODUCT_NOT_FOUND_DESCRIPTION = 'Product not found';

@ApiTags('products')
@ApiBearerAuth('user-jwt')
@ApiCookieAuth(SESSION_COOKIE_NAME)
@UseGuards(JwtAuthGuard)
@Controller('products')
export class ProductsController {
  readonly #productsService: ProductsService;

  constructor(productsService: ProductsService) {
    this.#productsService = productsService;
  }

  @Get()
  @ApiOperation({
    summary: 'List personal Products',
    description:
      "Returns the authenticated Member's own Products (strict owner isolation), ordered by name, optionally " +
      'filtered by a case-insensitive `search` substring of the Product name. Per-100g columns are folded into ' +
      '`macrosPer100g` so pickers can pre-fill component macros from a picked Product.',
  })
  @ZodResponse({ status: 200, description: 'Personal Products of the Member', type: [ProductResponseDto] })
  @ApiResponse({ status: 400, description: 'Invalid filter query parameters' })
  @ApiResponse({ status: 401, description: UNAUTHORIZED_RESPONSE_DESCRIPTION })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: ProductQueryDto): Promise<ProductResponseDto[]> {
    return this.#productsService.list(user.id, query);
  }

  @Post()
  @ApiOperation({
    summary: 'Create a personal Product',
    description:
      'Creates a Member-owned personal Product with `source: personal` pinned server-side; the authenticated ' +
      'caller becomes the `ownerUserId`, so the payload can never create catalog- or household-sourced rows or ' +
      'products for another Member. Flat per-100g macros are stored on the Product columns.',
  })
  @ZodResponse({ status: 201, description: 'Personal Product created', type: ProductResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid product payload' })
  @ApiResponse({ status: 401, description: UNAUTHORIZED_RESPONSE_DESCRIPTION })
  create(@CurrentUser() user: AuthenticatedUser, @Body() body: CreatePersonalProductDto): Promise<ProductResponseDto> {
    return this.#productsService.create(user.id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete a personal Product',
    description:
      "Permanently deletes an owned personal Product. Other Members' products and unknown ids 404 with the " +
      'module convention, without leaking existence.',
  })
  @ApiResponse({ status: 204, description: 'Product deleted' })
  @ApiResponse({ status: 400, description: 'Invalid product UUID' })
  @ApiResponse({ status: 401, description: UNAUTHORIZED_RESPONSE_DESCRIPTION })
  @ApiResponse({ status: 404, description: PRODUCT_NOT_FOUND_DESCRIPTION })
  delete(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.#productsService.remove(user.id, id);
  }
}
