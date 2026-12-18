import { IsArray, IsBoolean, IsDateString, IsIn, IsOptional, IsString, Length, Matches, ValidateIf } from 'class-validator';

const JOD = /^\d+(\.\d{1,3})?$/;

export class OfferDto {
  @IsString() @Length(1, 120) nameAr!: string;
  @IsString() @Length(1, 120) nameEn!: string;
  @IsOptional() @IsString() @Length(0, 500) descriptionAr?: string;
  @IsOptional() @IsString() @Length(0, 500) descriptionEn?: string;
  @IsIn(['PERCENT', 'FIXED']) discountType!: 'PERCENT' | 'FIXED';
  @IsString() @Matches(JOD) value!: string;
  @IsOptional() @Matches(JOD) minOrderValue?: string;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsDateString() startsAt?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsDateString() endsAt?: string | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsArray() @IsString({ each: true }) productIds?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) categoryIds?: string[];
}

export class CouponDto {
  @IsString() @Matches(/^[A-Za-z0-9_-]{3,40}$/) code!: string;
  @IsIn(['PERCENT', 'FIXED']) discountType!: 'PERCENT' | 'FIXED';
  @IsString() @Matches(JOD) value!: string;
  @IsOptional() @Matches(JOD) minOrderTotal?: string;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsDateString() startsAt?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsDateString() endsAt?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @Matches(/^\d+$/) usageLimit?: string | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
