// Parvoz School — «Dars yuklamasi» (`/api/school/teaching-assignments`, TZ P14).

import { Module } from '@nestjs/common';
import { SchoolCoreModule } from '../school-core.module';
import { TeachingController } from './teaching.controller';
import { TeachingService } from './teaching.service';

@Module({
  imports: [SchoolCoreModule],
  controllers: [TeachingController],
  providers: [TeachingService],
})
export class TeachingModule {}
