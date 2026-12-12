export type OtpStatus = 'pending' | 'verified' | 'expired' | 'exhausted';

export interface OtpRecord {
  requestId: string;
  recipientKey: string;
  codeMac: string;
  expiresAt: Date;
  attempts: number;
  maxAttempts: number;
  status: OtpStatus;
}

export type VerifyOtpResult = {
  status:
    | 'verified'
    | 'invalid_code'
    | 'expired'
    | 'attempts_exceeded'
    | 'already_used'
    | 'not_found'
    | 'rate_limited';
};

export class Otp {
  constructor(readonly record: OtpRecord) {}

  verify(now: Date, matches: boolean): VerifyOtpResult {
    if (this.record.status === 'verified') return { status: 'already_used' };
    if (this.record.status === 'exhausted') return { status: 'attempts_exceeded' };
    if (this.record.status === 'expired' || this.record.expiresAt.getTime() <= now.getTime()) {
      this.record.status = 'expired';
      return { status: 'expired' };
    }

    if (matches) {
      this.record.status = 'verified';
      return { status: 'verified' };
    }

    this.record.attempts += 1;
    if (this.record.attempts >= this.record.maxAttempts) {
      this.record.status = 'exhausted';
      return { status: 'attempts_exceeded' };
    }
    return { status: 'invalid_code' };
  }
}
