import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Roles } from '../../common/decorators';
import { ConsumerJwtAuthGuard, RolesGuard } from '../../common/guards';
import { JwtPayload } from '../../common/interfaces/jwt-payload.interface';
import { Actor, MobileAllowed, SchoolAuth, SchoolPermissions } from '../auth/decorators';
import { SchoolActor } from '../auth/school-actor';
import { SchoolLearningChildService } from './school-learning-child.service';
import { SchoolLearningService } from './school-learning.service';
import { SchoolMaterialsService } from './school-materials.service';
import { TeacherAssignmentsService } from './teacher-assignments.service';

@ApiTags('School - Learning')
@SchoolAuth()
@Controller('school/learning')
export class SchoolLearningController {
  constructor(
    private readonly teacherAssignments: TeacherAssignmentsService,
    private readonly learning: SchoolLearningService,
    private readonly materialsSvc: SchoolMaterialsService,
  ) {}

  @Get('activity')
  @ApiOperation({ summary: 'Sinflar faolligi (Daily Learning, faqat sinf darajasi)' })
  activity(@Actor() actor: SchoolActor, @Query() query: Record<string, unknown>) {
    return this.learning.activity(actor, query);
  }

  @Get('interests')
  interests(@Actor() actor: SchoolActor) {
    return this.learning.interests(actor);
  }

  @Get('materials')
  materials(@Actor() actor: SchoolActor, @Query() query: Record<string, unknown>) {
    return this.learning.materials(actor, query);
  }

  @Post('materials')
  @ApiOperation({ summary: "Maktabning o'z materiali (matn + https havola)" })
  createMaterial(@Actor() actor: SchoolActor, @Body() body: unknown) {
    return this.materialsSvc.create(actor, body);
  }

  @Put('materials/:id')
  updateMaterial(@Actor() actor: SchoolActor, @Param('id') id: string, @Body() body: unknown) {
    return this.materialsSvc.update(actor, id, body);
  }

  @Delete('materials/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async archiveMaterial(@Actor() actor: SchoolActor, @Param('id') id: string) {
    await this.materialsSvc.archive(actor, id);
  }

  @Get('assignments')
  assignments(@Actor() actor: SchoolActor) {
    return this.learning.assignments(actor);
  }

  @Get('class-options')
  classOptions(@Actor() actor: SchoolActor) {
    return this.learning.classOptions(actor);
  }

  @Get('my-assignments')
  @MobileAllowed()
  @ApiOperation({ summary: "«Mening topshiriqlarim» (TZ U21): sahifalangan, ishlar soni bilan; ?pendingReview=true" })
  myAssignments(@Actor() actor: SchoolActor, @Query() query: Record<string, unknown>) {
    return this.teacherAssignments.mine(actor, query);
  }

  @Patch('assignments/:id')
  @MobileAllowed()
  @ApiOperation({ summary: "O'z topshirig'ini tahrirlash (TZ U21): sarlavha, izoh, muddat, vaqt" })
  updateAssignment(@Actor() actor: SchoolActor, @Param('id') id: string, @Body() body: unknown) {
    return this.teacherAssignments.update(actor, id, body);
  }

  @Post('assignments')
  @MobileAllowed()
  @SchoolPermissions('learning.assign')
  createAssignment(@Actor() actor: SchoolActor, @Body() body: unknown) {
    return this.learning.createAssignment(actor, body);
  }

  @Post('assignments/transfer')
  @HttpCode(200)
  transferAssignments(@Actor() actor: SchoolActor, @Body() body: unknown) {
    return this.learning.transferAssignments(actor, body);
  }

  @Delete('assignments/:id')
  @MobileAllowed()
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteAssignment(@Actor() actor: SchoolActor, @Param('id') id: string) {
    await this.learning.deleteAssignment(actor, id);
  }
}

/** Parvoz Growth bola ilovasi: maktab topshiriqlari. */
@ApiTags('School (child app)')
@ApiBearerAuth('consumer-jwt')
@UseGuards(ConsumerJwtAuthGuard, RolesGuard)
@Roles('CHILD')
@Controller('child/school/assignments')
export class SchoolLearningChildController {
  constructor(private readonly learning: SchoolLearningChildService) {}

  @Get()
  list(@CurrentUser() user: JwtPayload) {
    return this.learning.assignments(user.userId);
  }

  /** Maktab materiali: "O'qidim" (takroriy so'rov — o'zgarishsiz). */
  @Post(':id/read')
  @HttpCode(HttpStatus.OK)
  markRead(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.learning.markRead(user.userId, id);
  }
}
