import { PrismaService } from '@core/index';
import type { ProductResponse } from '@kajet/shared-contracts';
import { Injectable } from '@nestjs/common';

import { mapProductToResponse, PRODUCT_SELECT } from './product.mapper';

@Injectable()
export class ProductsService {
  readonly #prisma: PrismaService;

  constructor(prisma: PrismaService) {
    this.#prisma = prisma;
  }

  /**
   * Lists the authenticated Member's own Products under strict `ownerUserId`
   * isolation (issue #53): catalog- or household-sourced rows without a personal
   * owner are never returned here. Ordered by name for stable picker lists.
   */
  async list(userId: string): Promise<ProductResponse[]> {
    const records = await this.#prisma.product.findMany({
      where: { ownerUserId: userId },
      orderBy: { name: 'asc' },
      select: PRODUCT_SELECT,
    });
    return records.map(mapProductToResponse);
  }
}
