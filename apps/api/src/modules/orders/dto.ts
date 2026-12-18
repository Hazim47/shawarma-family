import { IsEnum, IsOptional, IsString, Length, Matches, MaxLength, ValidateNested, IsNotEmpty, ValidateIf } from 'class-validator';
import { Type } from 'class-transformer';

export enum OrderTypeDto {
  DELIVERY = 'DELIVERY',
  PICKUP = 'PICKUP',
}

export enum PaymentMethodDto {
  CASH_ON_DELIVERY = 'CASH_ON_DELIVERY',
  CASH_ON_PICKUP = 'CASH_ON_PICKUP',
}

export class DeliveryAddressDto {
  @IsString() @Length(2, 80) area!: string;
  @IsString() @Length(3, 200) street!: string;
  @IsOptional() @IsString() @MaxLength(60) building?: string;
  @IsOptional() @IsString() @MaxLength(60) apartment?: string;
}

export class CustomerDto {
  @IsString() @Length(2, 80) fullName!: string;
  @IsString() @Matches(/^\+?[0-9]{7,15}$/, { message: 'phone must contain 7-15 digits' }) phone!: string;
}

export class QuoteDto {
  @IsString() @Length(48, 48) cartToken!: string;
  @IsEnum(OrderTypeDto) orderType!: OrderTypeDto;
  @IsOptional() @IsString() @Length(1, 40) couponCode?: string;
}

export class CreateOrderDto {
  @IsString() @Length(48, 48) cartToken!: string;
  @IsString() @Length(8, 80) idempotencyKey!: string;
  @ValidateNested() @Type(() => CustomerDto) customer!: CustomerDto;
  @IsEnum(OrderTypeDto) orderType!: OrderTypeDto;
  @IsEnum(PaymentMethodDto) paymentMethod!: PaymentMethodDto;
  @ValidateIf((o) => o.orderType === OrderTypeDto.DELIVERY) @ValidateNested() @Type(() => DeliveryAddressDto)
  address?: DeliveryAddressDto;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
  @IsOptional() @IsString() @Length(1, 40) couponCode?: string;
}

export class TrackOrderQuery {
  @IsString() @IsNotEmpty() orderNumber!: string;
  @IsString() @IsNotEmpty() phone!: string;
}
