import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';

import { OtpService } from '../service/otp.service';
import { IssueOtpDto } from './dto/issue-otp.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';

@Controller()
export class OtpController {
  constructor(private readonly otp: OtpService) {}

  @MessagePattern({ cmd: 'otp.issue' })
  issue(@Payload() input: IssueOtpDto) {
    return this.otp.issue(input);
  }

  @MessagePattern({ cmd: 'otp.verify' })
  verify(@Payload() input: VerifyOtpDto) {
    return this.otp.verify(input);
  }
}
