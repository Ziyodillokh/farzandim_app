import { Module } from '@nestjs/common';
import { AttendanceModule } from '../attendance/attendance.module';
import { SchoolCoreModule } from '../school-core.module';
import { MeTodayService } from './me-today.service';
import { MeController } from './me.controller';

/** Xodimning o'zi haqidagi yo'llar (`/api/school/me/*`, TZ U10–U11). Soat — davomat soati (testlar uni almashtiradi). */
@Module({
  imports: [SchoolCoreModule, AttendanceModule],
  controllers: [MeController],
  providers: [MeTodayService],
})
export class MeModule {}
