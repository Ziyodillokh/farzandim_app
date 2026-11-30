import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Actor, SchoolAuth } from '../auth/decorators';
import { SchoolActor } from '../auth/school-actor';
import { PublicPageService } from './public-page.service';

@ApiTags('School - Public page')
@Controller('school')
export class PublicPageController {
  constructor(private readonly pages: PublicPageService) {}

  /** Karta QR'i ochadigan sahifa ma'lumoti (sessiyasiz). */
  @Get('public/page/:publicId')
  publicView(@Param('publicId') publicId: string) {
    return this.pages.publicView(publicId);
  }

  @Get('public-page')
  @SchoolAuth()
  get(@Actor() actor: SchoolActor) {
    return this.pages.get(actor);
  }

  @Put('public-page')
  @SchoolAuth()
  update(@Actor() actor: SchoolActor, @Body() body: unknown) {
    return this.pages.update(actor, body);
  }
}
