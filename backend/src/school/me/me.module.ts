import { Module } from '@nestjs/common';
import { AttendanceModule } from '../attendance/attendance.module';
import { SchoolCoreModule } from '../school-core.module';
import { MeTeachingService } from './me-teaching.service';
import { MeTodayService } from './me-today.service';
import { MeWeekService } from './me-week.service';
import { MeController } from './me.controller';

/** Xodimning o'zi haqidagi yo'llar (`/api/school/me/*`, TZ U10–U11, «Hafta»). Soat — davomat soati (testlar uni almashtiradi). */
@Module({
  imports: [SchoolCoreModule, AttendanceModule],
  controllers: [MeController],
  providers: [MeTodayService, MeTeachingService, MeWeekService],
})
export class MeModule {}
