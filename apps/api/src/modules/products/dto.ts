import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsInt, IsOptional, IsString, IsUrl, Length, Matches, Min, Max, ValidateNested, IsIn, ValidateIf } from 'class-validator';
import { PageQueryDto } from '../../common/utils/pagination';

const JOD = /^\d+(\.\d{1,3})?$/;

export class ProductSizeDto {
  @IsOptional() @IsString() id?: string;
  @IsString() @Length(1, 60) nameAr!: string;
  @IsString() @Length(1, 60) nameEn!: string;
  @IsString() @Matches(JOD, { message: 'priceDelta must be a JOD amount' }) priceDelta!: string;
  @IsOptional() @IsBoolean() isAvailable?: boolean;
  @IsOptional() @IsInt() @Min(0) sortOrder?: number;
}

export class ProductBaseDto {
  @IsString() @Length(1, 120) nameAr!: string;
  @IsString() @Length(1, 120) nameEn!: string;
  @IsOptional() @IsString() @Length(0, 1000) descriptionAr?: string;
  @IsOptional() @IsString() @Length(0, 1000) descriptionEn?: string;
  @IsString() @Matches(JOD, { message: 'basePrice must be a JOD amount' }) basePrice!: string;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @Matches(JOD, { message: 'discountPrice must be a JOD amount' }) discountPrice?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUrl({ require_tld: false }) imageUrl?: string | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsBoolean() isAvailable?: boolean;
  @IsOptional() @IsBoolean() isFeatured?: boolean;
  @IsOptional() @IsBoolean() isBestseller?: boolean;
  @IsOptional() @IsBoolean() isNew?: boolean;
  @IsOptional() @IsBoolean() isPromotional?: boolean;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(1) @Max(600) prepTimeMinutes?: number | null;
  @IsOptional() @IsInt() @Min(0) sortOrder?: number;
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => ProductSizeDto) sizes?: ProductSizeDto[];
}

export class CreateProductDto extends ProductBaseDto {
  @IsOptional() @IsString() @Length(1, 80) @Matches(/^[a-z0-9-]+$/) slug?: string;
  @IsString() categoryId!: string;
}

export class UpdateProductDto extends ProductBaseDto {
  @IsOptional() @IsString() categoryId?: string;
}

export class ListProductsQuery extends PageQueryDto {
  @IsOptional() @IsString() categorySlug?: string;
  @IsOptional() @IsString() categoryId?: string;
  @IsOptional() @IsString() search?: string;
  @IsOptional() @IsIn(['featured', 'bestseller', 'new', 'promotional']) flag?: 'featured' | 'bestseller' | 'new' | 'promotional';
  @IsOptional() @IsIn(['all', 'active', 'inactive']) status?: 'all' | 'active' | 'inactive';
  @IsOptional() @IsIn(['sortOrder', 'name', 'price', 'updatedAt']) sort?: 'sortOrder' | 'name' | 'price' | 'updatedAt';
}

export class AvailabilityDto {
  @IsBoolean() isAvailable!: boolean;
}
