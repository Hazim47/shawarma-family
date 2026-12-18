import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Patch, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CustomizationsService } from './customizations.service';
import { CreateGroupDto, CreateOptionDto, SetProductGroupsDto, UpdateGroupDto, UpdateOptionDto } from './dto';

@ApiTags('customizations')
@Controller()
export class CustomizationsController {
  constructor(private readonly svc: CustomizationsService) {}

  @Get('customization-groups')
  listPublic() { return this.svc.listGroups(false); }

  @Get('admin/customization-groups')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN')
  listAdmin(@Query('includeInactive') inc?: string) { return this.svc.listGroups(inc !== 'false'); }

  @Post('admin/customization-groups')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN')
  createGroup(@Body() dto: CreateGroupDto) { return this.svc.createGroup(dto); }

  @Patch('admin/customization-groups/:id')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN')
  updateGroup(@Param('id') id: string, @Body() dto: UpdateGroupDto) { return this.svc.updateGroup(id, dto); }

  @Delete('admin/customization-groups/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN')
  deleteGroup(@Param('id') id: string) { return this.svc.deleteGroup(id); }

  @Post('admin/customization-groups/:id/options')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN')
  createOption(@Param('id') id: string, @Body() dto: CreateOptionDto) { return this.svc.createOption(id, dto); }

  @Patch('admin/customization-options/:id')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN')
  updateOption(@Param('id') id: string, @Body() dto: UpdateOptionDto) { return this.svc.updateOption(id, dto); }

  @Delete('admin/customization-options/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN')
  deleteOption(@Param('id') id: string) { return this.svc.deleteOption(id); }

  @Put('admin/products/:id/customization-groups')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN')
  setProductGroups(@Param('id') id: string, @Body() dto: SetProductGroupsDto) { return this.svc.setProductGroups(id, dto.groupIds); }
}
