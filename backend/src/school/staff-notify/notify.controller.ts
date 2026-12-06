import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Actor, MobileAllowed, SchoolAuth } from '../auth/decorators';
import { SchoolActor } from '../auth/school-actor';
import { NotifyPolicyService } from './notify-policy.service';

/** Sokin soatlar (TZ U41): maktab siyosati (panel, `settings.manage`) va xodimning o'z sozlamasi (ilova va panel). */
@ApiTags('School - Notifications')
@SchoolAuth()
@Controller('school')
export class NotifyController {
  constructor(private readonly policy: NotifyPolicyService) {}

  @Get('settings/notifications')
  @ApiOperation({ summary: 'Maktab sokin soatlari (standart: du–sh 19:00–07:30, yakshanba, bayramlar)' })
  getPolicy(@Actor() actor: SchoolActor) {
    return this.policy.getPolicy(actor);
  }

  @Put('settings/notifications')
  @ApiOperation({ summary: 'Maktab sokin soatlarini o\'zgartirish (jurnalda)' })
  updatePolicy(@Actor() actor: SchoolActor, @Body() body: unknown) {
    return this.policy.updatePolicy(actor, body);
  }

  @Get('me/notify-prefs')
  @MobileAllowed()
  @ApiOperation({ summary: 'Maktab siyosati va o\'z sozlamam (qo\'shimcha sokin vaqt, shoshilinchga rozilik)' })
  getMine(@Actor() actor: SchoolActor) {
    return this.policy.getMine(actor);
  }

  @Put('me/notify-prefs')
  @MobileAllowed()
  @ApiOperation({ summary: 'O\'z bildirishnoma sozlamam (maktab siyosatini o\'zgartirmaydi)' })
  updateMine(@Actor() actor: SchoolActor, @Body() body: unknown) {
    return this.policy.updateMine(actor, body);
  }
}
