import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { OffersService } from './offers.service';
import { CouponDto, OfferDto } from './dto';

@ApiTags('offers')
@Controller()
export class OffersController {
  constructor(private readonly svc: OffersService) {}

  @Get('offers/active')
  active() { return this.svc.activePublic(); }

  @Get('admin/offers')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN')
  listOffers() { return this.svc.listAdmin(); }

  @Post('admin/offers')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN')
  createOffer(@Body() dto: OfferDto) { return this.svc.createOffer(dto); }

  @Patch('admin/offers/:id')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN')
  updateOffer(@Param('id') id: string, @Body() dto: OfferDto) { return this.svc.updateOffer(id, dto); }

  @Delete('admin/offers/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN')
  deleteOffer(@Param('id') id: string) { return this.svc.deleteOffer(id); }

  @Get('admin/coupons')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN')
  listCoupons() { return this.svc.listCoupons(); }

  @Post('admin/coupons')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN')
  createCoupon(@Body() dto: CouponDto) { return this.svc.createCoupon(dto); }

  @Patch('admin/coupons/:id')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN')
  updateCoupon(@Param('id') id: string, @Body() dto: CouponDto) { return this.svc.updateCoupon(id, dto); }

  @Delete('admin/coupons/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN')
  deleteCoupon(@Param('id') id: string) { return this.svc.deleteCoupon(id); }
}
