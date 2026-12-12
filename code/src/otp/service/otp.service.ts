import { BadRequestException, Injectable } from '@nestjs/common';
import { isEmail } from 'class-validator';

import { IssueOtpDto } from '../controller/dto/issue-otp.dto';
import { VerifyOtpDto } from '../controller/dto/verify-otp.dto';
import { OtpRepository } from '../repository/otp.repository';

@Injectable()
export class OtpService {
  constructor(private readonly repository: OtpRepository) {}

  issue(input: IssueOtpDto) {
    const trimmed = input.recipient.trim();
    const recipient = input.channel === 'email' ? trimmed.toLowerCase() : trimmed;
    if (input.channel === 'email' ? !isEmail(recipient) : !/^\+[1-9]\d{6,14}$/.test(recipient)) {
      throw new BadRequestException('Invalid OTP recipient');
    }

    return this.repository.issue({ ...input, recipient });
  }

  verify(input: VerifyOtpDto) {
    return this.repository.verify(input);
  }
}
