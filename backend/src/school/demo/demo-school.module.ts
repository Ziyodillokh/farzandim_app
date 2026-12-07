// «Namuna maktabi» (TZ P23): demo maktab seed'i, tungi tiklash va tekshiruvchi hisoblari sozlamalari.

import { Module } from '@nestjs/common';
import { SchoolCoreModule } from '../school-core.module';
import { DemoSchoolService } from './demo-school.service';
import { DemoSchoolSettings } from './demo-school.settings';

@Module({
  imports: [SchoolCoreModule],
  providers: [DemoSchoolSettings, DemoSchoolService],
  exports: [DemoSchoolSettings, DemoSchoolService],
})
export class DemoSchoolModule {}
