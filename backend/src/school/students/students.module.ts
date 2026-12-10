// Parvoz School — o'quvchilar, ota-onalar va Parvoz Parents bilan bog'lanish
// (`/api/school/students`, `/api/school/guardians`, `/api/parent/school`), o'quvchi kodi va bola ilovasi
// bog'lanishi (`/api/child/school/link*`, `/api/school/link-requests`).

import { Module } from '@nestjs/common';
import { AttendanceModule } from '../attendance/attendance.module';
import { CommsModule } from '../comms/comms.module';
import { SchoolCoreModule } from '../school-core.module';
import { ChildLinkController } from './child-link.controller';
import { ChildLinkService } from './child-link.service';
import { GuardiansController } from './guardians.controller';
import { GuardiansService } from './guardians.service';
import { LinkAttemptLimiter } from './link-attempt-limiter';
import { LinkDecisionNotifier } from './link-decision-notify.service';
import { LinkRequestsController } from './link-requests.controller';
import { LinkRequestsService } from './link-requests.service';
import { ParentLinksService } from './parent-links.service';
import { ParentSchoolController } from './parent-school.controller';
import { Student360Service } from './student-360.service';
import { StudentInvitesService } from './student-invites.service';
import { StudentsWriteService } from './students-write.service';
import { LeaderStudentsController, LeaderStudentsService } from './leader-students.controller';
import { StudentsController } from './students.controller';
import { StudentsService } from './students.service';

@Module({
  // AttendanceModule — rahbar kartasidagi «bugungi kirish» uchun `AttendanceClock` (testlarda vaqt boshqariladi).
  imports: [SchoolCoreModule, CommsModule, AttendanceModule],
  controllers: [StudentsController, GuardiansController, ParentSchoolController, ChildLinkController, LinkRequestsController, LeaderStudentsController],
  providers: [
    LeaderStudentsService,
    StudentsService,
    StudentsWriteService,
    Student360Service,
    GuardiansService,
    ParentLinksService,
    StudentInvitesService,
    ChildLinkService,
    LinkRequestsService,
    LinkAttemptLimiter,
    LinkDecisionNotifier,
  ],
  exports: [StudentsService, GuardiansService],
})
export class StudentsModule {}
