import { SESSION_COOKIE_NAME, UNAUTHORIZED_RESPONSE_DESCRIPTION } from '@core/index';
import { type AuthenticatedUser, CurrentUser, JwtAuthGuard } from '@modules/auth';
import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';

import { ProductResponseDto } from './dto/product-response.dto';
import { ProductsService } from './products.service';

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
      "Returns the authenticated Member's own Products (strict owner isolation), ordered by name. Per-100g " +
      'columns are folded into `macrosPer100g` so the Compound Meal builder can pre-fill component macros from ' +
      'a picked Product. Read-only: Product writes (Quick Kcal reuse, editing) land in later slices.',
  })
  @ZodResponse({ status: 200, description: 'Personal Products of the Member', type: [ProductResponseDto] })
  @ApiResponse({ status: 401, description: UNAUTHORIZED_RESPONSE_DESCRIPTION })
  list(@CurrentUser() user: AuthenticatedUser): Promise<ProductResponseDto[]> {
    return this.#productsService.list(user.id);
  }
}
