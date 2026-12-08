// «Rahbar» telefoni (TZ U56, U60, U61): e'lonlar, to'lovlar va hisobotlar — panel servislari ustidagi telefon ko'rinishlari.

import { Module } from '@nestjs/common';
import { AttendanceModule } from '../attendance/attendance.module';
import { AuditService } from '../audit/audit.service';
import { CommsModule } from '../comms/comms.module';
import { InsightsModule } from '../insights/insights.module';
import { StaffNotifyModule } from '../staff-notify/staff-notify.module';
import { SchoolCoreModule } from '../school-core.module';
import { LeaderAnnouncementsController } from './leader-announcements.controller';
import { LeaderAnnouncementsService } from './leader-announcements.service';
import { LeaderPaymentsController } from './leader-payments.controller';
import { LeaderPaymentsService } from './leader-payments.service';
import { LeaderReportsController } from './leader-reports.controller';
import { LeaderReportsService } from './leader-reports.service';

@Module({
  imports: [SchoolCoreModule, CommsModule, InsightsModule, AttendanceModule, StaffNotifyModule],
  controllers: [LeaderPaymentsController, LeaderReportsController, LeaderAnnouncementsController],
  providers: [LeaderPaymentsService, LeaderReportsService, LeaderAnnouncementsService, AuditService],
})
export class LeaderMobileModule {}
