import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { SettingsService } from './settings.service';
import { UpdateSettingsDto } from './dto';

@ApiTags('settings')
@Controller()
export class SettingsController {
  constructor(private readonly svc: SettingsService) {}

  @Get('settings')
  get() { return this.svc.get(); }

  @Patch('admin/settings')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN')
  update(@Body() dto: UpdateSettingsDto) { return this.svc.update(dto); }
}
