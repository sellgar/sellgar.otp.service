import { IsString, Matches } from 'class-validator';

export class VerifyOtpDto {
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{43}$/)
  requestId: string;

  @IsString()
  @Matches(/^\d{6}$/)
  code: string;
}
