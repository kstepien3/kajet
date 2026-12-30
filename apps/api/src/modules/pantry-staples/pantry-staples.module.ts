import { Module } from '@nestjs/common';

import { AuthModule } from '@modules/auth';

import { PantryStaplesController } from './pantry-staples.controller';
import { PantryStaplesService } from './pantry-staples.service';

@Module({
  imports: [AuthModule],
  controllers: [PantryStaplesController],
  providers: [PantryStaplesService],
  exports: [PantryStaplesService],
})
export class PantryStaplesModule {}
