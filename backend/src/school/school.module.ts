// Parvoz School — maktab paneli backend'i (`/api/school/*`).

import { Module } from '@nestjs/common';
import { FcmModule } from '../common/fcm/fcm.module';
import { AssessmentsModule } from './assessments/assessments.module';
import { AttendanceModule } from './attendance/attendance.module';
import { GateModule } from './gate/gate.module';
import { CareModule } from './care/care.module';
import { AuditController } from './audit/audit.controller';
import { AuditService } from './audit/audit.service';
import { SchoolAuthController } from './auth/school-auth.controller';
import { SchoolAuthService } from './auth/school-auth.service';
import { SchoolCredentialsService } from './auth/school-credentials.service';
import { SchoolTotpService } from './auth/school-totp.service';
import { ActivationService } from './mobile/activation.service';
import { MobileAuthController } from './mobile/mobile-auth.controller';
import { MobileConfigController } from './mobile/mobile-config.controller';
import { MobileAuthService } from './mobile/mobile-auth.service';
import { StaffAppAccessController } from './mobile/staff-app-access.controller';
import { StaffSessionsService } from './mobile/staff-sessions.service';
import { StaffDeletionService } from './staff/staff-deletion.service';
import { ClassesController } from './classes/classes.controller';
import { ClassesService } from './classes/classes.service';
import { CommsModule } from './comms/comms.module';
import { DevelopmentModule } from './development/development.module';
import { InsightsModule } from './insights/insights.module';
import { SchoolLearningModule } from './learning/school-learning.module';
import { ParentConnectModule } from './parent-connect/parent-connect.module';
import { ProfileController } from './profile/profile.controller';
import { ProfileService } from './profile/profile.service';
import { SchoolCoreModule } from './school-core.module';
import { SchoolModeModule } from './school-mode/school-mode.module';
import { StaffController } from './staff/staff.controller';
import { StudentCredentialsModule } from './credentials/student-credentials.module';
import { LeaderStaffController } from './staff/leader-staff.controller';
import { LeaderStaffService } from './staff/leader-staff.service';
import { StaffService } from './staff/staff.service';
import { StudentsModule } from './students/students.module';
import { TeachingModule } from './teaching/teaching.module';
import { TimetableModule } from './timetable/timetable.module';
import { MeModule } from './me/me.module';
import { SchoolInfoController } from './structure/school-info.controller';
import { SchoolInfoService } from './structure/school-info.service';
import { PublicPageController } from './structure/public-page.controller';
import { PublicPageService } from './structure/public-page.service';
import { StaffNotifyModule } from './staff-notify/staff-notify.module';
import { DemoSchoolModule } from './demo/demo-school.module';
import { LeaderMobileModule } from './leader-mobile/leader-mobile.module';

@Module({
  imports: [SchoolCoreModule, FcmModule, StudentsModule, AttendanceModule, CommsModule, SchoolModeModule, CareModule, InsightsModule, SchoolLearningModule, AssessmentsModule, DevelopmentModule, TimetableModule, StudentCredentialsModule, ParentConnectModule, TeachingModule, MeModule, StaffNotifyModule, DemoSchoolModule, LeaderMobileModule, GateModule],
  controllers: [
    SchoolAuthController,
    MobileAuthController,
    MobileConfigController,
    SchoolInfoController,
    PublicPageController,
    ClassesController,
    StaffController,
    StaffAppAccessController,
    LeaderStaffController,
    AuditController,
    ProfileController,
  ],
  providers: [
    SchoolAuthService,
    SchoolCredentialsService,
    SchoolTotpService,
    MobileAuthService,
    ActivationService,
    StaffSessionsService,
    SchoolInfoService,
    PublicPageService,
    ClassesService,
    StaffService,
    LeaderStaffService,
    StaffDeletionService,
    AuditService,
    ProfileService,
  ],
})
export class SchoolModule {}
