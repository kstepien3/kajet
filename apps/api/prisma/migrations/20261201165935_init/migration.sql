-- CreateEnum
CREATE TYPE "Language" AS ENUM ('pl', 'en');

-- CreateEnum
CREATE TYPE "UnitSystem" AS ENUM ('metric', 'imperial');

-- CreateEnum
CREATE TYPE "AppMode" AS ENUM ('simple', 'macro');

-- CreateEnum
CREATE TYPE "HouseholdRole" AS ENUM ('owner', 'member');

-- CreateEnum
CREATE TYPE "RecipeOriginType" AS ENUM ('original', 'imported');

-- CreateEnum
CREATE TYPE "ProductSource" AS ENUM ('open_food_facts', 'usda', 'personal', 'household');

-- CreateEnum
CREATE TYPE "MealSlot" AS ENUM ('breakfast', 'lunch_dinner', 'supper', 'snack_other');

-- CreateEnum
CREATE TYPE "EatUnit" AS ENUM ('portion', 'piece', 'g', 'ml');

-- CreateEnum
CREATE TYPE "IngredientUnit" AS ENUM ('g', 'ml', 'pcs', 'tbsp', 'tsp', 'pinch');

-- CreateEnum
CREATE TYPE "SupermarketAisle" AS ENUM ('produce', 'dairy', 'meat_fish', 'bakery', 'dry_goods', 'frozen', 'spices', 'beverages', 'household', 'other');

-- CreateEnum
CREATE TYPE "ImportSourceKind" AS ENUM ('link', 'pdf_plan', 'photo', 'raw_text');

-- CreateEnum
CREATE TYPE "ImportJobStatus" AS ENUM ('queued', 'processing', 'completed', 'failed');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT,
    "display_name" TEXT NOT NULL,
    "initials" VARCHAR(4) NOT NULL,
    "language" "Language" NOT NULL DEFAULT 'en',
    "unit_system" "UnitSystem" NOT NULL DEFAULT 'metric',
    "app_mode" "AppMode" NOT NULL DEFAULT 'simple',
    "daily_kcal_goal" INTEGER,
    "daily_protein_goal" DOUBLE PRECISION,
    "daily_carbs_goal" DOUBLE PRECISION,
    "daily_fat_goal" DOUBLE PRECISION,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "households" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "invite_code" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "households_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "household_members" (
    "id" UUID NOT NULL,
    "household_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "HouseholdRole" NOT NULL DEFAULT 'member',
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "household_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "products" (
    "id" UUID NOT NULL,
    "external_id" TEXT,
    "source" "ProductSource" NOT NULL,
    "owner_user_id" UUID,
    "household_id" UUID,
    "name" TEXT NOT NULL,
    "brand" TEXT,
    "aisle" "SupermarketAisle" NOT NULL DEFAULT 'other',
    "kcal_per_100" DOUBLE PRECISION NOT NULL,
    "protein_per_100" DOUBLE PRECISION NOT NULL,
    "carbs_per_100" DOUBLE PRECISION NOT NULL,
    "fat_per_100" DOUBLE PRECISION NOT NULL,
    "default_unit" "IngredientUnit" NOT NULL DEFAULT 'g',
    "grams_per_piece" DOUBLE PRECISION,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recipes" (
    "id" UUID NOT NULL,
    "owner_user_id" UUID NOT NULL,
    "household_id" UUID,
    "title" TEXT NOT NULL,
    "source_type" "RecipeOriginType" NOT NULL,
    "source_url" TEXT,
    "is_public" BOOLEAN NOT NULL DEFAULT false,
    "active_time_minutes" INTEGER NOT NULL,
    "total_time_minutes" INTEGER NOT NULL,
    "base_servings" DOUBLE PRECISION NOT NULL DEFAULT 2,
    "equipment" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "family_note" TEXT,
    "unit_conversions" JSONB NOT NULL DEFAULT '{}',
    "ingredients" JSONB NOT NULL DEFAULT '[]',
    "steps" JSONB NOT NULL DEFAULT '[]',
    "cached_per_portion_macros" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "recipes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meal_plan_entries" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "household_id" UUID,
    "plan_date" DATE NOT NULL,
    "slot" "MealSlot" NOT NULL,
    "recipe_id" UUID,
    "cook_portions" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "eat_portions" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "eat_unit" "EatUnit" NOT NULL DEFAULT 'portion',
    "eating_out" BOOLEAN NOT NULL DEFAULT false,
    "quick_kcal_label" TEXT,
    "quick_macros" JSONB,
    "components" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "meal_plan_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shopping_list_items" (
    "id" UUID NOT NULL,
    "household_id" UUID NOT NULL,
    "product_id" UUID,
    "name" TEXT NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL,
    "unit" "IngredientUnit" NOT NULL,
    "aisle" "SupermarketAisle" NOT NULL DEFAULT 'other',
    "checked" BOOLEAN NOT NULL DEFAULT false,
    "is_manual" BOOLEAN NOT NULL DEFAULT false,
    "member_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "plan_week_start" DATE,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shopping_list_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pantry_items" (
    "id" UUID NOT NULL,
    "household_id" UUID NOT NULL,
    "product_id" UUID,
    "name" TEXT NOT NULL,
    "aisle" "SupermarketAisle" NOT NULL DEFAULT 'spices',
    "last_bought_at" TIMESTAMP(3),
    "is_low" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pantry_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_jobs" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "household_id" UUID,
    "source_kind" "ImportSourceKind" NOT NULL,
    "status" "ImportJobStatus" NOT NULL DEFAULT 'queued',
    "source_url" TEXT,
    "raw_text" TEXT,
    "target_language" "Language" NOT NULL DEFAULT 'en',
    "unit_system" "UnitSystem" NOT NULL DEFAULT 'metric',
    "result_recipe_id" UUID,
    "error_message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "import_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "households_invite_code_key" ON "households"("invite_code");

-- CreateIndex
CREATE INDEX "household_members_user_id_idx" ON "household_members"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "household_members_household_id_user_id_key" ON "household_members"("household_id", "user_id");

-- CreateIndex
CREATE INDEX "products_source_external_id_idx" ON "products"("source", "external_id");

-- CreateIndex
CREATE INDEX "products_owner_user_id_idx" ON "products"("owner_user_id");

-- CreateIndex
CREATE INDEX "products_household_id_idx" ON "products"("household_id");

-- CreateIndex
CREATE INDEX "recipes_owner_user_id_idx" ON "recipes"("owner_user_id");

-- CreateIndex
CREATE INDEX "recipes_household_id_idx" ON "recipes"("household_id");

-- CreateIndex
CREATE INDEX "recipes_source_type_idx" ON "recipes"("source_type");

-- CreateIndex
CREATE INDEX "meal_plan_entries_user_id_plan_date_idx" ON "meal_plan_entries"("user_id", "plan_date");

-- CreateIndex
CREATE INDEX "meal_plan_entries_household_id_plan_date_idx" ON "meal_plan_entries"("household_id", "plan_date");

-- CreateIndex
CREATE INDEX "shopping_list_items_household_id_checked_idx" ON "shopping_list_items"("household_id", "checked");

-- CreateIndex
CREATE INDEX "shopping_list_items_household_id_plan_week_start_idx" ON "shopping_list_items"("household_id", "plan_week_start");

-- CreateIndex
CREATE INDEX "pantry_items_household_id_idx" ON "pantry_items"("household_id");

-- CreateIndex
CREATE INDEX "import_jobs_user_id_status_idx" ON "import_jobs"("user_id", "status");

-- AddForeignKey
ALTER TABLE "household_members" ADD CONSTRAINT "household_members_household_id_fkey" FOREIGN KEY ("household_id") REFERENCES "households"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "household_members" ADD CONSTRAINT "household_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_household_id_fkey" FOREIGN KEY ("household_id") REFERENCES "households"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_household_id_fkey" FOREIGN KEY ("household_id") REFERENCES "households"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meal_plan_entries" ADD CONSTRAINT "meal_plan_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meal_plan_entries" ADD CONSTRAINT "meal_plan_entries_household_id_fkey" FOREIGN KEY ("household_id") REFERENCES "households"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meal_plan_entries" ADD CONSTRAINT "meal_plan_entries_recipe_id_fkey" FOREIGN KEY ("recipe_id") REFERENCES "recipes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shopping_list_items" ADD CONSTRAINT "shopping_list_items_household_id_fkey" FOREIGN KEY ("household_id") REFERENCES "households"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shopping_list_items" ADD CONSTRAINT "shopping_list_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pantry_items" ADD CONSTRAINT "pantry_items_household_id_fkey" FOREIGN KEY ("household_id") REFERENCES "households"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pantry_items" ADD CONSTRAINT "pantry_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_household_id_fkey" FOREIGN KEY ("household_id") REFERENCES "households"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_result_recipe_id_fkey" FOREIGN KEY ("result_recipe_id") REFERENCES "recipes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Domain Integrity Constraints
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_imported_never_public" CHECK (NOT ("source_type" = 'imported' AND "is_public" = true));
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_positive_servings" CHECK ("base_servings" > 0 AND "active_time_minutes" >= 0 AND "total_time_minutes" >= "active_time_minutes");
ALTER TABLE "meal_plan_entries" ADD CONSTRAINT "meal_plan_entries_positive_portions" CHECK ("cook_portions" > 0 AND "eat_portions" > 0);

