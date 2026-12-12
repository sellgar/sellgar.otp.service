import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { IssueOtpDto } from './issue-otp.dto';
import { VerifyOtpDto } from './verify-otp.dto';

describe('OTP command payloads', () => {
  it('accepts leading zeroes as a string', async () => {
    expect(
      await validate(plainToInstance(VerifyOtpDto, { requestId: 'a'.repeat(43), code: '000123' })),
    ).toHaveLength(0);
  });
  it.each([123456, '12345', '1234567', '12345x'])('rejects an invalid code %s', async (code) => {
    expect(
      (await validate(plainToInstance(VerifyOtpDto, { requestId: 'a'.repeat(43), code }))).length,
    ).toBeGreaterThan(0);
  });
  it('rejects a database UUID as the request identifier', async () => {
    expect(
      (
        await validate(
          plainToInstance(VerifyOtpDto, {
            requestId: '00000000-0000-4000-8000-000000000001',
            code: '123456',
          }),
        )
      ).length,
    ).toBeGreaterThan(0);
  });
  it('rejects an arbitrary channel', async () => {
    expect(
      (await validate(plainToInstance(IssueOtpDto, { channel: 'http', recipient: 'example.org' })))
        .length,
    ).toBeGreaterThan(0);
  });
});
