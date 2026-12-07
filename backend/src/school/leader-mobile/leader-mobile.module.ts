// «Rahbar» telefoni (TZ U60, U61): to'lovlar va hisobotlar — panel servislari ustidagi telefon ko'rinishlari.

import { Module } from '@nestjs/common';
import { AttendanceModule } from '../attendance/attendance.module';
import { AuditService } from '../audit/audit.service';
import { CommsModule } from '../comms/comms.module';
import { InsightsModule } from '../insights/insights.module';
import { SchoolCoreModule } from '../school-core.module';
import { LeaderPaymentsController } from './leader-payments.controller';
import { LeaderPaymentsService } from './leader-payments.service';
import { LeaderReportsController } from './leader-reports.controller';
import { LeaderReportsService } from './leader-reports.service';

@Module({
  imports: [SchoolCoreModule, CommsModule, InsightsModule, AttendanceModule],
  controllers: [LeaderPaymentsController, LeaderReportsController],
  providers: [LeaderPaymentsService, LeaderReportsService, AuditService],
})
export class LeaderMobileModule {}
