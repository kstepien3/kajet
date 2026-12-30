import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import type { App } from 'supertest/types';

import { AppModule } from '@api/app.module';
import { PrismaService } from '@core/index';

describe('PostgreSQL integrity constraints (E2E)', () => {
  async function setup() {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    const app = moduleRef.createNestApplication<INestApplication<App>>();
    app.useLogger(false);
    await app.init();

    const prisma = app.get(PrismaService);
    const pool = new Pool({ connectionString: process.env['DATABASE_URL'] });
    const sql = readFileSync(resolve(import.meta.dirname, '../../../api/prisma/constraints.sql'), 'utf8');

    await pool.query(sql);
    await pool.query(sql);

    const user = await prisma.user.create({
      data: {
        email: `constraints-${randomUUID()}@example.com`,
        displayName: 'Constraint Tester',
      },
    });
    const household = await prisma.household.create({
      data: {},
    });

    return {
      prisma,
      pool,
      user,
      household,
      cleanup: async () => {
        await prisma.shoppingListItem.deleteMany({ where: { householdId: household.id } });
        await prisma.recipe.deleteMany({ where: { ownerUserId: user.id } });
        await prisma.household.delete({ where: { id: household.id } });
        await prisma.user.delete({ where: { id: user.id } });
        await pool.end();
        await app.close();
      },
    };
  }

  it('should reject imported recipes marked public via PostgreSQL CHECK constraint', async () => {
    const { prisma, user, cleanup } = await setup();

    try {
      await expect(
        prisma.recipe.create({
          data: {
            ownerUserId: user.id,
            title: 'Illegal Public Import',
            sourceType: 'imported',
            isPublic: true,
            activeTimeMinutes: 10,
            totalTimeMinutes: 20,
          },
        })
      ).rejects.toThrow(/chk_recipes_imported_not_public/);

      const privateImport = await prisma.recipe.create({
        data: {
          ownerUserId: user.id,
          title: 'Private Import',
          sourceType: 'imported',
          isPublic: false,
          activeTimeMinutes: 10,
          totalTimeMinutes: 20,
        },
      });
      expect(privateImport.isPublic).toBe(false);

      const publicOriginal = await prisma.recipe.create({
        data: {
          ownerUserId: user.id,
          title: 'Public Original',
          sourceType: 'original',
          isPublic: true,
          activeTimeMinutes: 10,
          totalTimeMinutes: 20,
        },
      });
      await expect(
        prisma.recipe.update({
          where: { id: publicOriginal.id },
          data: { sourceType: 'imported' },
        })
      ).rejects.toThrow(/chk_recipes_imported_not_public/);
    } finally {
      await cleanup();
    }
  });

  it('should reject duplicate non-manual shopping items for the same household, week, and aggregationKey', async () => {
    const { prisma, pool, household, cleanup } = await setup();
    const weekStart = new Date('2026-12-07T00:00:00.000Z');

    try {
      const indexResult = await pool.query(
        "SELECT indexname FROM pg_indexes WHERE tablename = 'shopping_list_items' AND indexname = 'idx_shopping_list_items_non_manual_unique'"
      );
      expect(indexResult.rowCount).toBe(1);

      await prisma.shoppingListItem.create({
        data: {
          householdId: household.id,
          planWeekStart: weekStart,
          aggregationKey: 'name:milk|ml',
          name: 'Milk',
          quantity: 500,
          unit: 'ml',
          isManual: false,
        },
      });

      await expect(
        prisma.shoppingListItem.create({
          data: {
            householdId: household.id,
            planWeekStart: weekStart,
            aggregationKey: 'name:milk|ml',
            name: 'Milk',
            quantity: 250,
            unit: 'ml',
            isManual: false,
          },
        })
      ).rejects.toThrow(/Unique constraint failed/);

      const manualDuplicate = await prisma.shoppingListItem.create({
        data: {
          householdId: household.id,
          planWeekStart: weekStart,
          aggregationKey: null,
          name: 'Milk',
          quantity: 1,
          unit: 'pcs',
          isManual: true,
        },
      });
      expect(manualDuplicate.isManual).toBe(true);
    } finally {
      await cleanup();
    }
  });
});
