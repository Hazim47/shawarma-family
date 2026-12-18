import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, UseGuards, Patch, Headers, BadRequestException, DefaultValuePipe, ParseIntPipe } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtService } from '@nestjs/jwt';
import { IsIn, IsOptional, IsString, Length } from 'class-validator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';
import { OrdersService } from './orders.service';
import { AdminOrdersService } from './admin-orders.service';
import { CreateOrderDto, QuoteDto, TrackOrderQuery } from './dto';

class ChangeStatusDto {
  @IsIn(['CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED']) status!: string;
  @IsOptional() @IsString() @Length(0, 300) note?: string;
}

class InternalNotesDto {
  @IsOptional() @IsString() @Length(0, 2000) internalNotes?: string;
}

/** Attaches the user if a valid access token is present; never rejects. Used so guests can order too. */
async function optionalUser(jwt: JwtService, auth: string | undefined): Promise<string | undefined> {
  if (!auth?.startsWith('Bearer ')) return undefined;
  try {
    const p = await jwt.verifyAsync<{ sub: string; type: string }>(auth.slice(7), { secret: process.env.JWT_ACCESS_SECRET });
    return p.type === 'access' ? p.sub : undefined;
  } catch {
    return undefined;
  }
}

@ApiTags('orders')
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService, private readonly jwt: JwtService) {}

  @Post('quote')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  quote(@Body() dto: QuoteDto) { return this.orders.quote(dto); }

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async create(@Body() dto: CreateOrderDto, @Headers('authorization') auth?: string) {
    return this.orders.create(dto, await optionalUser(this.jwt, auth));
  }

  @Get('track')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  track(@Query() q: TrackOrderQuery) { return this.orders.track(q.orderNumber, q.phone); }

  @Get('me')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles('CUSTOMER')
  mine(@CurrentUser() u: AuthUser) { return this.orders.listMine(u.id); }

  @Get('me/:id')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles('CUSTOMER')
  mineDetail(@CurrentUser() u: AuthUser, @Param('id') id: string) { return this.orders.detailMine(u.id, id); }

  @Post('me/:id/reorder')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles('CUSTOMER')
  reorder(@CurrentUser() u: AuthUser, @Param('id') id: string, @Headers('x-cart-token') cartToken?: string) {
    return this.orders.reorder(u.id, id, cartToken && /^[a-f0-9]{48}$/.test(cartToken) ? cartToken : undefined);
  }
}

@ApiTags('admin: orders')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('admin/orders')
export class AdminOrdersController {
  constructor(private readonly admin: AdminOrdersService) {}

  @Get()
  list(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('orderType') orderType?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page?: number,
    @Query('pageSize', new DefaultValuePipe(20), ParseIntPipe) pageSize?: number,
  ) {
    const fromDate = from ? new Date(from) : undefined;
    const toDate = to ? new Date(to) : undefined;
    if ((fromDate && isNaN(+fromDate)) || (toDate && isNaN(+toDate))) throw new BadRequestException({ code: 'BAD_DATE', message: 'Invalid date filter' });
    return this.admin.list({
      search: search?.trim() || undefined,
      status: status || undefined,
      orderType: orderType || undefined,
      from: fromDate,
      to: toDate ? new Date(toDate.getTime() + 24 * 3600 * 1000 - 1) : undefined,
      page: Math.max(1, page!),
      pageSize: Math.min(100, Math.max(1, pageSize!)),
    });
  }

  @Get(':id')
  detail(@Param('id') id: string) { return this.admin.detail(id); }

  @Patch(':id/status')
  changeStatus(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() dto: ChangeStatusDto) {
    return this.admin.changeStatus(id, dto.status, u.id, dto.note);
  }

  @Patch(':id/internal-notes')
  notes(@Param('id') id: string, @Body() dto: InternalNotesDto) {
    return this.admin.updateInternalNotes(id, dto.internalNotes?.trim() || null);
  }
}
