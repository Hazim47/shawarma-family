import { IsEmail, IsString, Length, Matches, MinLength, MaxLength, IsOptional } from 'class-validator';

export class RegisterDto {
  @IsEmail() email!: string;

  @IsString() @MinLength(10) @MaxLength(128)
  password!: string;

  @IsString() @Length(2, 80)
  fullName!: string;

  @IsString() @Matches(/^\+?[0-9]{7,15}$/, { message: 'phone must contain 7-15 digits' })
  phone!: string;
}

export class LoginDto {
  @IsEmail() email!: string;
  @IsString() @MaxLength(128) password!: string;
}

export class ChangePasswordDto {
  @IsString() currentPassword!: string;
  @IsString() @MinLength(10) @MaxLength(128) newPassword!: string;
}

export class UpdateProfileDto {
  @IsOptional() @IsString() @Length(2, 80) fullName?: string;
  @IsOptional() @IsString() @Matches(/^\+?[0-9]{7,15}$/) phone?: string;
}
