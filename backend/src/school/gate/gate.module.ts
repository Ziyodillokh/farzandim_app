// «Parvoz Gate» — kirish nuqtasi qurilmalari (`/api/school/gate/*`): o'qigichlar ulangan doimiy yoqiq kompyuter
// brauzer sahifasisiz ishlaydi; panelda «Kirish nuqtalari» bo'limi.

import { Module } from '@nestjs/common';
import { AttendanceModule } from '../attendance/attendance.module';
import { SchoolCoreModule } from '../school-core.module';
import { GateDeviceGuard, GateThrottlerGuard } from './gate-device.guard';
import { GateDevicesService } from './gate-devices.service';
import { GateLinkService } from './gate-link.service';
import { GateDeviceController, GateDevicesController } from './gate.controller';

@Module({
  imports: [SchoolCoreModule, AttendanceModule],
  controllers: [GateDevicesController, GateDeviceController],
  providers: [GateDevicesService, GateLinkService, GateDeviceGuard, GateThrottlerGuard],
})
export class GateModule {}
