// Parvoz School — «Dars yuklamasi» (`/api/school/teaching-assignments`, TZ P14) va maktabning o'z fanlari
// (`/api/school/custom-subjects`).

import { Module } from '@nestjs/common';
import { SchoolCoreModule } from '../school-core.module';
import { CustomSubjectsController } from './custom-subjects.controller';
import { CustomSubjectsService } from './custom-subjects.service';
import { TeachingController } from './teaching.controller';
import { TeachingService } from './teaching.service';

@Module({
  imports: [SchoolCoreModule],
  controllers: [TeachingController, CustomSubjectsController],
  providers: [TeachingService, CustomSubjectsService],
})
export class TeachingModule {}
