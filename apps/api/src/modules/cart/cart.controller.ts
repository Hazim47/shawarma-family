import { Body, Controller, Delete, Get, Headers, HttpCode, HttpStatus, Param, Patch, Post, UnauthorizedException } from '@nestjs/common';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { CartService } from './cart.service';
import { AddCartItemDto, UpdateCartItemDto } from './dto';

/** Guest carts are addressed by an opaque token sent in the X-Cart-Token header. */
function tokenOf(token: string | undefined): string {
  if (!token || !/^[a-f0-9]{48}$/.test(token)) throw new UnauthorizedException({ code: 'CART_TOKEN_MISSING', message: 'Missing or invalid cart token' });
  return token;
}

@ApiTags('cart')
@Controller('cart')
export class CartController {
  constructor(private readonly cart: CartService) {}

  @Post()
  create() { return this.cart.create(); }

  @Get()
  @ApiHeader({ name: 'X-Cart-Token', required: true })
  get(@Headers('x-cart-token') token: string) { return this.cart.get(tokenOf(token)); }

  @Post('items')
  @ApiHeader({ name: 'X-Cart-Token', required: true })
  add(@Headers('x-cart-token') token: string, @Body() dto: AddCartItemDto) { return this.cart.addItem(tokenOf(token), dto); }

  @Patch('items/:itemId')
  @ApiHeader({ name: 'X-Cart-Token', required: true })
  update(@Headers('x-cart-token') token: string, @Param('itemId') itemId: string, @Body() dto: UpdateCartItemDto) {
    return this.cart.updateItem(tokenOf(token), itemId, dto);
  }

  @Delete('items/:itemId')
  @ApiHeader({ name: 'X-Cart-Token', required: true })
  remove(@Headers('x-cart-token') token: string, @Param('itemId') itemId: string) { return this.cart.removeItem(tokenOf(token), itemId); }

  @Delete('items')
  @ApiHeader({ name: 'X-Cart-Token', required: true })
  @HttpCode(HttpStatus.OK)
  clear(@Headers('x-cart-token') token: string) { return this.cart.clear(tokenOf(token)); }
}
