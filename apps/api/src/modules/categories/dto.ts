import { IsBoolean, IsInt, IsOptional, IsString, IsUrl, Length, Matches, Min } from 'class-validator';

export class CreateCategoryDto {
  @IsString() @Length(1, 80) nameAr!: string;
  @IsString() @Length(1, 80) nameEn!: string;
  @IsOptional() @IsString() @Length(1, 80) @Matches(/^[a-z0-9-]+$/) slug?: string;
  @IsOptional() @IsUrl({ require_tld: false }) imageUrl?: string;
  @IsOptional() @IsInt() @Min(0) sortOrder?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateCategoryDto {
  @IsOptional() @IsString() @Length(1, 80) nameAr?: string;
  @IsOptional() @IsString() @Length(1, 80) nameEn?: string;
  @IsOptional() @IsUrl({ require_tld: false }) imageUrl?: string | null;
  @IsOptional() @IsInt() @Min(0) sortOrder?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
