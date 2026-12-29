import { Module } from '@nestjs/common';

import { AuthModule } from '@modules/auth';

import { MealPlansSuggestionsService } from './meal-plans-suggestions.service';
import { MealPlansController } from './meal-plans.controller';
import { MealPlansService } from './meal-plans.service';

@Module({
  imports: [AuthModule],
  controllers: [MealPlansController],
  providers: [MealPlansService, MealPlansSuggestionsService],
  exports: [MealPlansService],
})
export class MealPlansModule {}
