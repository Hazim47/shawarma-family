import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query, UseGuards, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { ProductsService } from './products.service';
import { AvailabilityDto, CreateProductDto, ListProductsQuery, UpdateProductDto } from './dto';

@ApiTags('products')
@Controller()
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get('products')
  list(@Query() q: ListProductsQuery) { return this.products.listPublic(q); }

  @Get('products/:slug')
  bySlug(@Param('slug') slug: string) { return this.products.getPublicBySlug(slug); }

  @Get('admin/products')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN')
  adminList(@Query() q: ListProductsQuery) { return this.products.listAdmin(q); }

  @Get('admin/products/:id')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN')
  adminGet(@Param('id') id: string) { return this.products.getAdmin(id); }

  @Post('admin/products')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN')
  create(@Body() dto: CreateProductDto) { return this.products.create(dto); }

  @Patch('admin/products/:id')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN')
  update(@Param('id') id: string, @Body() dto: UpdateProductDto) { return this.products.update(id, dto); }

  @Put('admin/products/:id/availability')
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN')
  availability(@Param('id') id: string, @Body() dto: AvailabilityDto) { return this.products.setAvailability(id, dto.isAvailable); }

  @Delete('admin/products/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN')
  remove(@Param('id') id: string) { return this.products.remove(id); }
}
