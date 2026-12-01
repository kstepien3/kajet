/*
  Warnings:

  - You are about to drop the `pantry_items` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "pantry_items" DROP CONSTRAINT "pantry_items_household_id_fkey";

-- DropForeignKey
ALTER TABLE "pantry_items" DROP CONSTRAINT "pantry_items_product_id_fkey";

-- AlterTable
ALTER TABLE "recipes" ADD COLUMN     "per_portion_macros_override" JSONB;

-- AlterTable
ALTER TABLE "shopping_list_items" ADD COLUMN     "aggregation_key" TEXT;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "active_household_id" UUID;

-- DropTable
DROP TABLE "pantry_items";

-- CreateTable
CREATE TABLE "pantry_staples" (
    "id" UUID NOT NULL,
    "household_id" UUID NOT NULL,
    "product_id" UUID,
    "name" TEXT NOT NULL,
    "aisle" "SupermarketAisle" NOT NULL DEFAULT 'spices',
    "last_bought_at" TIMESTAMP(3),
    "is_low" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pantry_staples_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pantry_staples_household_id_idx" ON "pantry_staples"("household_id");

-- CreateIndex
CREATE INDEX "users_active_household_id_idx" ON "users"("active_household_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_active_household_id_fkey" FOREIGN KEY ("active_household_id") REFERENCES "households"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pantry_staples" ADD CONSTRAINT "pantry_staples_household_id_fkey" FOREIGN KEY ("household_id") REFERENCES "households"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pantry_staples" ADD CONSTRAINT "pantry_staples_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Partial unique index for non-manual weekly planner shopping items
CREATE UNIQUE INDEX "shopping_list_items_auto_agg_key_idx"
  ON "shopping_list_items"("household_id", "plan_week_start", "aggregation_key")
  WHERE "is_manual" = false AND "plan_week_start" IS NOT NULL AND "aggregation_key" IS NOT NULL;

