import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';

export class IssueOtpDto {
  @IsIn(['email', 'sms'])
  channel: 'email' | 'sms';

  @IsString()
  @MinLength(1)
  @MaxLength(254)
  recipient: string;
}
