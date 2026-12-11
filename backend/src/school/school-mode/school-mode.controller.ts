import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Actor, MobileAllowed, SchoolAuth, SchoolPermissions, StepUp } from '../auth/decorators';
import { SchoolActor } from '../auth/school-actor';
import { SchoolModeControlService } from './school-mode-control.service';
import { SchoolModePolicyService } from './school-mode-policy.service';
import { SchoolModeReadsService } from './school-mode-reads.service';

@ApiTags('School - School Mode')
@SchoolAuth()
@Controller('school/school-mode')
export class SchoolModeController {
  constructor(
    private readonly reads: SchoolModeReadsService,
    private readonly policies: SchoolModePolicyService,
    private readonly control: SchoolModeControlService,
  ) {}

  @Get('overview')
  @MobileAllowed('leader')
  @SchoolPermissions('schoolMode.view')
  @ApiOperation({ summary: 'Jonli holat: sinflar, qurilmalar, smenalar, favqulodda holat (ilovada — rahbar, TZ U57)' })
  overview(@Actor() actor: SchoolActor) {
    return this.reads.overview(actor);
  }

  @Get('devices')
  devices(@Actor() actor: SchoolActor, @Query() query: Record<string, unknown>) {
    return this.reads.devices(actor, query);
  }

  @Post('remind')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Ruxsati yo\'q qurilmalar ota-onalariga push-eslatma' })
  remind(@Actor() actor: SchoolActor, @Body() body: { studentIds?: unknown } | undefined) {
    return this.policies.remindParents(actor, body?.studentIds);
  }

  @Get('policy')
  policy(@Actor() actor: SchoolActor) {
    return this.reads.policy(actor);
  }

  @Put('policy')
  updatePolicy(@Actor() actor: SchoolActor, @Body() body: unknown) {
    return this.policies.updatePolicy(actor, body);
  }

  @Post('policy/apps')
  addAllowedApp(@Actor() actor: SchoolActor, @Body() body: unknown) {
    return this.policies.addAllowedApp(actor, body);
  }

  @Delete('policy/apps/:appId')
  removeAllowedApp(@Actor() actor: SchoolActor, @Param('appId') appId: string) {
    return this.policies.removeAllowedApp(actor, appId);
  }

  @Get('shifts')
  shifts(@Actor() actor: SchoolActor) {
    return this.reads.shifts(actor);
  }

  @Put('shifts/:id')
  updateShift(@Actor() actor: SchoolActor, @Param('id') id: string, @Body() body: unknown) {
    return this.policies.updateShift(actor, id, body);
  }

  /** Ilovada — rahbar («Istisnolar · N», TZ U57): o'quvchi, sinf, muddat, sabab, kim berdi. */
  @Get('exceptions')
  @MobileAllowed('leader')
  @SchoolPermissions('schoolMode.view')
  exceptions(@Actor() actor: SchoolActor, @Query() query: Record<string, unknown>) {
    return this.reads.exceptions(actor, query);
  }

  @Post('exceptions')
  createException(@Actor() actor: SchoolActor, @Body() body: unknown) {
    return this.control.createException(actor, body);
  }

  /** Ilovada — rahbar, qayta tasdiq bilan (TZ U62): o'quvchi telefoni darhol cheklovga qaytadi. */
  @Post('exceptions/:id/revoke')
  @MobileAllowed('leader')
  @StepUp()
  @SchoolPermissions('schoolMode.exception')
  @HttpCode(HttpStatus.OK)
  revokeException(@Actor() actor: SchoolActor, @Param('id') id: string) {
    return this.control.revokeException(actor, id);
  }

  /**
   * Ilovada — rahbar, 3 soniya bosib turish bilan; qayta tasdiqsiz — tezlik muhim (TZ U57, U62 istisnosi). Ixtiyoriy
   * `parentMessage` — yoqilgach ta'sir doirasidagi ota-onalarga shoshilinch e'lon (yuborilmasa ham rejim yoqilgan qoladi).
   */
  @Post('emergency')
  @MobileAllowed('leader')
  @SchoolPermissions('schoolMode.emergency')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Favqulodda o\'chirish (butun maktab yoki sinflar)' })
  activateEmergency(@Actor() actor: SchoolActor, @Body() body: unknown) {
    return this.control.activateEmergency(actor, body);
  }

  /** O'chirish (cheklovni qaytarish) — telefonda qayta tasdiq bilan: haqiqiy favqulodda holatni bekor qilib qo'yadi (U62). */
  @Post('emergency/off')
  @MobileAllowed('leader')
  @StepUp()
  @SchoolPermissions('schoolMode.emergency')
  @HttpCode(HttpStatus.OK)
  deactivateEmergency(@Actor() actor: SchoolActor) {
    return this.control.deactivateEmergency(actor);
  }

  @Get('classes/now')
  classesNow(@Actor() actor: SchoolActor) {
    return this.reads.classesNow(actor);
  }

  @Get('classes/:id/now')
  classNow(@Actor() actor: SchoolActor, @Param('id') id: string) {
    return this.reads.classNow(actor, id);
  }
}
