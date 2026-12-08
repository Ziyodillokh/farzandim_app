// Ota-ona ↔ maktab aloqasi (`/api/parent/school/contacts|threads|students/:id/overview`,
// `/api/school/parent-threads/*`, `/api/school/leader/escalations/*`): kontaktlar, maxfiy yozishmalar, rahbariyatga
// bildirilgan suhbatlar va farzand statistikasi.

import { Module } from '@nestjs/common';
import { AttendanceModule } from '../attendance/attendance.module';
import { CommsModule } from '../comms/comms.module';
import { LeaderEscalationsController, LeaderEscalationsService } from './leader-escalations';
import { SchoolCoreModule } from '../school-core.module';
import { StaffNotifyModule } from '../staff-notify/staff-notify.module';
import { ParentConnectController } from './parent-connect.controller';
import { ParentOverviewService } from './parent-overview.service';
import { ParentThreadsService } from './parent-threads.service';
import { StaffParentThreadsController } from './staff-parent-threads.controller';
import { StaffThreadsService } from './staff-threads.service';

@Module({
  imports: [SchoolCoreModule, CommsModule, AttendanceModule, StaffNotifyModule],
  controllers: [ParentConnectController, StaffParentThreadsController, LeaderEscalationsController],
  providers: [ParentThreadsService, StaffThreadsService, ParentOverviewService, LeaderEscalationsService],
})
export class ParentConnectModule {}
