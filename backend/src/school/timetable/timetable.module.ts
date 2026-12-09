// Parvoz School — sinf dars jadvali (`/api/school/timetable`), dars o'rinbosarlari (`/api/school/timetable/substitutions`)
// va bola ilovasi (`/api/child/school/timetable`).

import { Module } from '@nestjs/common';
import { AttendanceModule } from '../attendance/attendance.module';
import { SchoolCoreModule } from '../school-core.module';
import { SubstitutionsService } from './substitutions.service';
import { TimetableChildService } from './timetable-child.service';
import { SubstitutionsController, TimetableChildController, TimetableController } from './timetable.controller';
import { TimetableService } from './timetable.service';

@Module({
  // `AttendanceClock` — o'rinbosarlarning «bugun»i davomat soati bilan bir xil.
  imports: [SchoolCoreModule, AttendanceModule],
  controllers: [TimetableController, SubstitutionsController, TimetableChildController],
  providers: [TimetableService, SubstitutionsService, TimetableChildService],
})
export class TimetableModule {}
