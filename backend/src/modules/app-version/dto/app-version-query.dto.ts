import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';

export enum AppType {
  parent = 'parent',
  child = 'child',
  teacher = 'teacher',
}

export class AppVersionQueryDto {
  @ApiProperty({ enum: AppType, description: 'App type: parent, child or teacher («Parvoz Employees»)' })
  @IsEnum(AppType)
  app: AppType;
}
