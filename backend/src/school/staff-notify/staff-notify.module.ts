import { Module } from '@nestjs/common';
import { FcmModule } from '../../common/fcm/fcm.module';
import { StaffPushService } from '../mobile/staff-push.service';
import { SchoolCoreModule } from '../school-core.module';
import { NotifyPolicyService } from './notify-policy.service';
import { NotifyController } from './notify.controller';
import { StaffPushDispatcher } from './staff-push-dispatcher.service';
import { StaffPushQueueService } from './staff-push-queue.service';

/**
 * Xodim pushlari (TZ P17–P18): FCM orqali yuborish, navbat, dispetcher (sokin soatlar, joriy dars, yig'ma, kunlik chegara)
 * va sokin soatlar sozlamasi. Ishlab chiqaruvchilar `StaffPushQueueService.enqueue` ni chaqiradi.
 */
@Module({
  imports: [SchoolCoreModule, FcmModule],
  controllers: [NotifyController],
  providers: [StaffPushService, StaffPushQueueService, StaffPushDispatcher, NotifyPolicyService],
  exports: [StaffPushService, StaffPushQueueService],
})
export class StaffNotifyModule {}
