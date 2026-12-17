import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { FastifyRequest } from 'fastify';
import { SCHOOL_GATE_IP_LIMIT, SCHOOL_GATE_LIMIT, SCHOOL_GATE_PAIR_LIMIT } from '../../common/throttle/throttle.config';
import { StructuredThrottlerGuard } from '../../common/throttle/structured-throttler.guard';
import { Actor, SchoolAuth } from '../auth/decorators';
import { SchoolActor } from '../auth/school-actor';
import { CurrentGate, GateDeviceGuard, GateThrottlerGuard } from './gate-device.guard';
import { GateDevicesService } from './gate-devices.service';
import { GateDeviceAuth, GateLinkService } from './gate-link.service';

/** «Kirish nuqtalari» — panel (`gates.manage`: direktor, admin). */
@ApiTags('School - Gate devices')
@SchoolAuth()
@Controller('school/gate/devices')
export class GateDevicesController {
  constructor(private readonly devices: GateDevicesService) {}

  @Get()
  list(@Actor() actor: SchoolActor) {
    return this.devices.list(actor);
  }

  /** `{ name }` → `{ device, pairCode, pairCodeExpiresAt }` (kod faqat shu javobda). */
  @Post()
  create(@Actor() actor: SchoolActor, @Body() body: unknown) {
    return this.devices.create(actor, body);
  }

  @Post(':id/pair-code')
  @HttpCode(HttpStatus.OK)
  pairCode(@Actor() actor: SchoolActor, @Param('id') id: string) {
    return this.devices.newPairCode(actor, id);
  }

  @Patch(':id')
  rename(@Actor() actor: SchoolActor, @Param('id') id: string, @Body() body: unknown) {
    return this.devices.rename(actor, id, body);
  }

  @Delete(':id')
  revoke(@Actor() actor: SchoolActor, @Param('id') id: string) {
    return this.devices.revoke(actor, id);
  }
}

/** Qurilmaning o'zi (Parvoz Gate agenti): ulash — kod bilan, qolgani — qurilma kaliti bilan. */
@ApiTags('School - Gate device')
@Controller('school/gate')
export class GateDeviceController {
  constructor(private readonly link: GateLinkService) {}

  @Post('pair')
  @HttpCode(HttpStatus.OK)
  @UseGuards(StructuredThrottlerGuard)
  @Throttle({ schoolGatePair: SCHOOL_GATE_PAIR_LIMIT })
  @ApiOperation({ summary: 'Ulash kodi → qurilma kaliti (bir martalik kod)' })
  pair(@Body() body: unknown, @Req() req: FastifyRequest) {
    return this.link.pair(body, req.ip);
  }

  @Post('tap')
  @HttpCode(HttpStatus.OK)
  @UseGuards(GateThrottlerGuard, GateDeviceGuard)
  @Throttle({ schoolGate: SCHOOL_GATE_LIMIT, schoolGateIp: SCHOOL_GATE_IP_LIMIT })
  @ApiOperation({ summary: "Karta tegishi: `{ uid, reader, tappedAt? }` → `{ result, time, suspicious, status, holder }`" })
  tap(@CurrentGate() device: GateDeviceAuth, @Body() body: unknown) {
    return this.link.tap(device, body);
  }

  @Post('heartbeat')
  @HttpCode(HttpStatus.OK)
  @UseGuards(GateThrottlerGuard, GateDeviceGuard)
  @Throttle({ schoolGate: SCHOOL_GATE_LIMIT, schoolGateIp: SCHOOL_GATE_IP_LIMIT })
  @ApiOperation({ summary: 'Yurak urishi: holat → server vaqti' })
  heartbeat(@CurrentGate() device: GateDeviceAuth, @Body() body: unknown, @Req() req: FastifyRequest) {
    return this.link.heartbeat(device, body, req.ip);
  }
}
