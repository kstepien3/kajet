import { Module } from '@nestjs/common';

import { AuthModule } from '@modules/auth';

import { RecipePdfService } from './recipe-pdf.service';
import { RecipesController } from './recipes.controller';
import { RecipesService } from './recipes.service';

@Module({
  imports: [AuthModule],
  controllers: [RecipesController],
  providers: [RecipesService, RecipePdfService],
  exports: [RecipesService, RecipePdfService],
})
export class RecipesModule {}
