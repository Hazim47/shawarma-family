import { IsBoolean, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';

export class SetCustomerStatusDto {
  @IsBoolean() isActive!: boolean;
}

export class AddressDto {
  @IsOptional() @IsString() @MaxLength(40) label?: string;
  @IsString() @Length(2, 80) area!: string;
  @IsString() @Length(3, 200) street!: string;
  @IsOptional() @IsString() @MaxLength(60) building?: string;
  @IsOptional() @IsString() @MaxLength(60) apartment?: string;
  @IsOptional() @IsString() @MaxLength(300) notes?: string;
}

export class UpdateProfileDto {
  @IsOptional() @IsString() @Length(2, 80) fullName?: string;
  @IsOptional() @IsString() @Matches(/^\+?[0-9]{7,15}$/) phone?: string;
}
