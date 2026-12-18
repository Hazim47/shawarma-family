import { ArrayMaxSize, IsArray, IsInt, IsOptional, IsString, Length, Max, Min, ValidateIf } from 'class-validator';

export class AddCartItemDto {
  @IsString() productId!: string;
  @IsOptional() @IsString() sizeId?: string;
  @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) optionIds: string[] = [];
  @IsInt() @Min(1) @Max(50) quantity: number = 1;
  @IsOptional() @IsString() @Length(0, 300) specialInstructions?: string;
}

export class UpdateCartItemDto {
  @IsOptional() @IsInt() @Min(1) @Max(50) quantity?: number;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() sizeId?: string | null;
  @IsOptional() @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) optionIds?: string[];
  @IsOptional() @IsString() @Length(0, 300) specialInstructions?: string;
}
