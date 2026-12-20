import { PrismaService } from '@core/index';
import type { CreatePersonalProductInput, ProductQuery, ProductResponse } from '@kajet/shared-contracts';
import { Injectable, NotFoundException } from '@nestjs/common';

import { Prisma, ProductSource } from '../../generated/prisma/client';
import {
  CONTRACT_TO_INGREDIENT_UNIT,
  CONTRACT_TO_SUPERMARKET_AISLE,
  mapProductToResponse,
  PRODUCT_SELECT,
} from './product.mapper';

@Injectable()
export class ProductsService {
  readonly #prisma: PrismaService;

  constructor(prisma: PrismaService) {
    this.#prisma = prisma;
  }

  /**
   * Lists the authenticated Member's own Products under strict `ownerUserId`
   * isolation (issue #53): catalog- or household-sourced rows without a personal
   * owner are never returned here. Ordered by name for stable picker lists; an
   * optional `search` narrows to a case-insensitive substring of the Product name.
   */
  async list(userId: string, query: ProductQuery = {}): Promise<ProductResponse[]> {
    const records = await this.#prisma.product.findMany({
      where: {
        source: ProductSource.personal,
        ownerUserId: userId,
        ...(query.search !== undefined ? { name: { contains: query.search, mode: Prisma.QueryMode.insensitive } } : {}),
      },
      orderBy: { name: 'asc' },
      select: PRODUCT_SELECT,
    });
    return records.map(mapProductToResponse);
  }

  /**
   * Creates a Member-owned personal Product (issue #54): `source` is pinned to
   * `personal` and the caller becomes `ownerUserId`, so a payload can never
   * create catalog- or household-sourced rows or products for another Member.
   * Per-100g contract macros are unfolded onto the flat Product columns.
   */
  async create(userId: string, input: CreatePersonalProductInput): Promise<ProductResponse> {
    const created = await this.#prisma.product.create({
      data: {
        source: ProductSource.personal,
        ownerUserId: userId,
        name: input.name,
        brand: input.brand ?? null,
        aisle: CONTRACT_TO_SUPERMARKET_AISLE[input.aisle],
        defaultUnit: CONTRACT_TO_INGREDIENT_UNIT[input.defaultUnit],
        gramsPerPiece: input.gramsPerPiece ?? null,
        kcalPer100: input.macrosPer100g.kcal,
        proteinPer100: input.macrosPer100g.proteinG,
        carbsPer100: input.macrosPer100g.carbsG,
        fatPer100: input.macrosPer100g.fatG,
      },
      select: PRODUCT_SELECT,
    });
    return mapProductToResponse(created);
  }

  /**
   * Permanently deletes an owned personal Product. Rows owned by another Member
   * (or unowned catalog rows) never match the ownership-scoped delete and 404
   * with the module's existing Product convention, without leaking existence.
   */
  async remove(userId: string, productId: string): Promise<void> {
    const deleted = await this.#prisma.product.deleteMany({
      where: { id: productId, source: ProductSource.personal, ownerUserId: userId },
    });
    if (deleted.count === 0) throw new NotFoundException('Product not found');
  }
}
