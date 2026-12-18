import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Min,
  Max,
  ValidateIf,
} from "class-validator";
import { IsArray, ArrayUnique } from "class-validator";
export class CreateGroupDto {
  @IsString() @Length(1, 80) nameAr!: string;
  @IsString() @Length(1, 80) nameEn!: string;
  @IsOptional() @IsString() @Matches(/^(SINGLE|MULTIPLE)$/) type?:
    | "SINGLE"
    | "MULTIPLE";
  @IsOptional() @IsBoolean() isRequired?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(20) minSelect?: number;
  @IsOptional() @IsInt() @Min(1) @Max(20) maxSelect?: number;
  @IsOptional() @IsInt() @Min(0) sortOrder?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateGroupDto extends CreateGroupDto {}

export class CreateOptionDto {
  @IsString() @Length(1, 80) nameAr!: string;
  @IsString() @Length(1, 80) nameEn!: string;
  @IsString()
  @Matches(/^\d+(\.\d{1,3})?$/, {
    message: "additionalPrice must be a JOD amount with up to 3 decimals",
  })
  additionalPrice!: string;
  @IsOptional() @IsBoolean() isAvailable?: boolean;
  @IsOptional() @IsInt() @Min(0) sortOrder?: number;
}

export class UpdateOptionDto extends CreateOptionDto {}

export class SetProductGroupsDto {
  /** Ordered list of group ids attached to a product. */
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  groupIds!: string[];
}
