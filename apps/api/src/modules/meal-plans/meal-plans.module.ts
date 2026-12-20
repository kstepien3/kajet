import { AuthModule } from '@modules/auth';
import { Module } from '@nestjs/common';

import { MealPlansController } from './meal-plans.controller';
import { MealPlansService } from './meal-plans.service';
import { MealPlansSuggestionsService } from './meal-plans-suggestions.service';

@Module({
  imports: [AuthModule],
  controllers: [MealPlansController],
  providers: [MealPlansService, MealPlansSuggestionsService],
  exports: [MealPlansService],
})
export class MealPlansModule {}
