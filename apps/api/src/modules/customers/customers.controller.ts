import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, UseGuards, ParseIntPipe, DefaultValuePipe, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';
import { CustomersService } from './customers.service';
import { AddressDto, SetCustomerStatusDto, UpdateProfileDto } from './dto';

@ApiTags('customers')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('CUSTOMER')
@Controller('customers/me')
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Get() getMe(@CurrentUser() u: AuthUser) { return this.customers.getMe(u.id); }
  @Patch() updateMe(@CurrentUser() u: AuthUser, @Body() dto: UpdateProfileDto) { return this.customers.updateMe(u.id, dto); }
  @Get('addresses') listAddresses(@CurrentUser() u: AuthUser) { return this.customers.listAddresses(u.id); }
  @Post('addresses') createAddress(@CurrentUser() u: AuthUser, @Body() dto: AddressDto) { return this.customers.createAddress(u.id, dto); }
  @Put('addresses/:id') updateAddress(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() dto: AddressDto) { return this.customers.updateAddress(u.id, id, dto); }
  @Delete('addresses/:id') @HttpCode(HttpStatus.NO_CONTENT) deleteAddress(@CurrentUser() u: AuthUser, @Param('id') id: string) { return this.customers.deleteAddress(u.id, id); }
  @Get('orders') orders(@CurrentUser() u: AuthUser) { return this.customers.orderHistory(u.id); }
}

@ApiTags('admin: customers')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('admin/customers')
export class AdminCustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Get()
  list(
    @Query('search') search?: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page?: number,
    @Query('pageSize', new DefaultValuePipe(20), ParseIntPipe) pageSize?: number,
  ) {
    return this.customers.adminList(search?.trim() || undefined, Math.max(1, page!), Math.min(100, Math.max(1, pageSize!)));
  }

  @Get(':id') detail(@Param('id') id: string) { return this.customers.adminDetail(id); }

  @Patch(':id/status')
  setStatus(@CurrentUser() actor: AuthUser, @Param('id') id: string, @Body() dto: SetCustomerStatusDto) {
    return this.customers.setCustomerStatus(actor.id, id, dto.isActive);
  }
}
