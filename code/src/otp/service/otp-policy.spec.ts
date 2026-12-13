import { ConfigService } from '@nestjs/config';
import { OtpPolicy } from './otp-policy';

describe('OTP policy', () => {
  it('uses bounded defaults', () => {
    const policy = new OtpPolicy(new ConfigService());
    expect(policy.ttlSeconds).toBe(600);
    expect(policy.maxAttempts).toBe(5);
    expect(policy.developmentMode).toBe(false);
  });
  it.each(['true', 'false'])('reads the explicit development mode %s', (value) => {
    const policy = new OtpPolicy(new ConfigService({ OTP_DEVELOPMENT_MODE: value }));
    expect(policy.developmentMode).toBe(value === 'true');
  });
  it.each(['', '1', 'TRUE', 'yes'])('rejects an ambiguous development mode %s', (value) => {
    expect(() => new OtpPolicy(new ConfigService({ OTP_DEVELOPMENT_MODE: value }))).toThrow(
      'Invalid configuration: OTP_DEVELOPMENT_MODE',
    );
  });
  it.each(['0', '-1', 'NaN', '1.5', '1000000'])('rejects an unsafe TTL %s', (value) => {
    expect(() => new OtpPolicy(new ConfigService({ OTP_TTL_SECONDS: value }))).toThrow();
  });
});
