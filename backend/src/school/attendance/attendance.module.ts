// Parvoz School — Attendance moduli (`/api/school/attendance/*`, kiosk,
// Parvoz Growth QR kirishi `/api/child/school/*`, Parvoz Parents `/api/parent/school/*`).

import { Module } from '@nestjs/common';
import { FcmModule } from '../../common/fcm/fcm.module';
import { SchoolCoreModule } from '../school-core.module';
import { SchoolModeModule } from '../school-mode/school-mode.module';
import { StaffNotifyModule } from '../staff-notify/staff-notify.module';
import { AbsenceNoticeExcusedCron } from './absence-notice-excused';
import { AbsenceNoticeParentService } from './absence-notice-parent.service';
import { AbsenceNoticePushService } from './absence-notice-push.service';
import { AbsenceNoticeParentController, AbsenceNoticesController } from './absence-notices.controller';
import { AbsenceNoticesService } from './absence-notices.service';
import { AttendanceAbsenceCron } from './attendance-absence.cron';
import { AttendanceArrivalService } from './attendance-arrival.service';
import { AttendanceBoardService } from './attendance-board.service';
import { AttendanceConflictService } from './attendance-conflict.service';
import { AttendanceEarlyExitPushService } from './attendance-early-exit-push.service';
import { AttendanceEscalationCron } from './attendance-escalation.cron';
import { AttendanceChildHistoryService } from './attendance-child-history.service';
import { AttendanceChildService } from './attendance-child.service';
import { AttendanceChildController, AttendanceParentController } from './attendance-consumer.controller';
import { AttendanceEarlyExitService } from './attendance-early-exit.service';
import { AttendanceHistoryController } from './attendance-history.controller';
import { AttendanceKioskController } from './attendance-kiosk.controller';
import { KioskTokenService } from './attendance-kiosk-token';
import { AttendanceKioskService } from './attendance-kiosk.service';
import { AttendanceMarkingService } from './attendance-marking.service';
import { AttendanceMovementService } from './attendance-movement.service';
import { AttendanceNotifyService } from './attendance-notify.service';
import { AttendanceParentService } from './attendance-parent.service';
import { AttendanceReportsService } from './attendance-reports.service';
import { AttendanceClock } from './attendance-time';
import { AttendanceController } from './attendance.controller';
import { CardKeyService } from './card-keys.service';
import { CardTapService } from './card-tap.service';
import { CardsController } from './cards.controller';
import { CardReservationsService } from './card-reservations.service';
import { CardsService } from './cards.service';
import { StaffCardReservationsService } from './staff-card-reservations.service';
import { StaffCardsService } from './staff-cards.service';
import { StaffDaysService } from './staff-days.service';
import { StaffTimeController } from './staff-time.controller';
import { NotInClassParentCron } from './not-in-class.cron';
import { RollCallController } from './roll-call.controller';
import { RollCallPushCron } from './roll-call-push.cron';
import { RollCallService } from './roll-call.service';

@Module({
  imports: [SchoolCoreModule, FcmModule, SchoolModeModule, StaffNotifyModule],
  controllers: [
    AttendanceController,
    AttendanceKioskController,
    AttendanceHistoryController,
    AttendanceChildController,
    AttendanceParentController,
    AbsenceNoticesController,
    AbsenceNoticeParentController,
    CardsController,
    StaffTimeController,
    RollCallController,
  ],
  providers: [
    AttendanceClock,
    KioskTokenService,
    AttendanceNotifyService,
    AttendanceMovementService,
    AttendanceArrivalService,
    AttendanceBoardService,
    AttendanceMarkingService,
    AttendanceKioskService,
    AttendanceEarlyExitService,
    AttendanceEarlyExitPushService,
    AttendanceEscalationCron,
    AttendanceConflictService,
    RollCallService,
    RollCallPushCron,
    NotInClassParentCron,
    AttendanceReportsService,
    AttendanceChildService,
    AttendanceChildHistoryService,
    AttendanceParentService,
    AttendanceAbsenceCron,
    AbsenceNoticesService,
    AbsenceNoticeParentService,
    AbsenceNoticePushService,
    AbsenceNoticeExcusedCron,
    CardKeyService,
    CardsService,
    CardReservationsService,
    CardTapService,
    StaffCardsService,
    StaffDaysService,
    StaffCardReservationsService,
  ],
  exports: [AttendanceBoardService, AttendanceClock, AbsenceNoticesService, CardTapService],
})
export class AttendanceModule {}
