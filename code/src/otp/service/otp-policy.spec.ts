import { ConfigService } from '@nestjs/config';
import { OtpPolicy } from './otp-policy';

describe('OTP policy', () => {
  it('uses bounded defaults', () => {
    const policy = new OtpPolicy(new ConfigService());
    expect(policy.ttlSeconds).toBe(600);
    expect(policy.maxAttempts).toBe(5);
  });
  it.each(['0', '-1', 'NaN', '1.5', '1000000'])('rejects an unsafe TTL %s', (value) => {
    expect(() => new OtpPolicy(new ConfigService({ OTP_TTL_SECONDS: value }))).toThrow();
  });
});
