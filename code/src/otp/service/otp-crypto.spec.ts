import { ConfigService } from '@nestjs/config';

import { OtpCrypto } from './otp-crypto';

const key = 'unit-test-key-'.repeat(4);
describe('OTP secrets', () => {
  const crypto = new OtpCrypto(new ConfigService({ OTP_HMAC_KEY: key }));
  it('uses a separate unpredictable request identifier and six-digit code', () => {
    const requestId = crypto.createRequestId();
    expect(requestId).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(crypto.createRequestId()).not.toBe(requestId);
    expect(crypto.createCode()).toMatch(/^\d{6}$/);
  });
  it('binds the code MAC to the request', () => {
    const mac = crypto.codeMac('first', '000123');
    expect(mac).toMatch(/^[a-f0-9]{64}$/);
    expect(crypto.matches('first', '000123', mac)).toBe(true);
    expect(crypto.matches('second', '000123', mac)).toBe(false);
    expect(crypto.matches('first', '000124', mac)).toBe(false);
    expect(crypto.matches('first', '000123', '')).toBe(false);
  });
  it('separates recipient channels and MAC purposes', () => {
    expect(crypto.recipientKey('sms', '123456')).not.toBe(crypto.recipientKey('email', '123456'));
    expect(crypto.recipientKey('code', '123456')).not.toBe(crypto.codeMac('code', '123456'));
  });
  it('fails closed without a sufficiently long independent key', () => {
    expect(() => new OtpCrypto(new ConfigService({ OTP_HMAC_KEY: 'short' }))).toThrow();
    expect(() => new OtpCrypto(new ConfigService())).toThrow();
  });
});
