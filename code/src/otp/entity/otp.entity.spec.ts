import { Otp, OtpRecord } from './otp.entity';

const now = new Date('2026-12-13T10:00:00Z');
function record(): OtpRecord {
  return {
    requestId: 'request',
    recipientKey: 'recipient',
    codeMac: 'mac',
    expiresAt: new Date(now.getTime() + 1000),
    attempts: 0,
    maxAttempts: 3,
    status: 'pending',
  };
}

describe('OTP lifecycle', () => {
  it('accepts a valid code once', () => {
    const otp = new Otp(record());
    expect(otp.verify(now, true)).toEqual({ status: 'verified' });
    expect(otp.verify(now, true)).toEqual({ status: 'already_used' });
    expect(otp.record.attempts).toBe(0);
  });
  it('counts failed attempts and blocks even a correct code after exhaustion', () => {
    const otp = new Otp(record());
    expect(otp.verify(now, false).status).toBe('invalid_code');
    expect(otp.verify(now, false).status).toBe('invalid_code');
    expect(otp.verify(now, false).status).toBe('attempts_exceeded');
    expect(otp.verify(now, true).status).toBe('attempts_exceeded');
    expect(otp.record.attempts).toBe(3);
  });
  it('rejects a code at the expiry boundary without counting a failed guess', () => {
    const otp = new Otp(record());
    expect(otp.verify(otp.record.expiresAt, true)).toEqual({ status: 'expired' });
    expect(otp.record.attempts).toBe(0);
  });
  it('allows success after a wrong code while attempts remain', () => {
    const otp = new Otp(record());
    otp.verify(now, false);
    expect(otp.verify(now, true).status).toBe('verified');
    expect(otp.record.attempts).toBe(1);
  });
});
