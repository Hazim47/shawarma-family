import { IsBoolean, IsInt, IsObject, IsOptional, IsString, IsUrl, Length, Matches, Max, Min, ValidateIf } from 'class-validator';

const JOD = /^\d+(\.\d{1,3})?$/;

export class UpdateSettingsDto {
  @IsOptional() @IsString() @Length(1, 120) nameAr?: string;
  @IsOptional() @IsString() @Length(1, 120) nameEn?: string;
  @IsOptional() @IsString() @Length(0, 1000) descriptionAr?: string;
  @IsOptional() @IsString() @Length(0, 1000) descriptionEn?: string;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUrl({ require_tld: false }) logoUrl?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @Matches(/^\+?[0-9 ]{7,20}$/) phone?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @Matches(/^\+?[0-9]{7,15}$/) whatsappNumber?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @Length(0, 300) addressAr?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @Length(0, 300) addressEn?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUrl({ require_tld: false }) googleMapsUrl?: string | null;
  @IsOptional() @IsObject() workingHours?: Record<string, { open: string; close: string; closed?: boolean }>;
  @IsOptional() @Matches(JOD) deliveryFee?: string;
  @IsOptional() @Matches(JOD) minimumOrder?: string;
  @IsOptional() @IsInt() @Min(0) @Max(600) estimatedPrepMinutes?: number;
  @IsOptional() @IsObject() socialLinks?: Record<string, string>;
  @IsOptional() @IsBoolean() isOpen?: boolean;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @Length(0, 300) closedMessageAr?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @Length(0, 300) closedMessageEn?: string | null;
}
