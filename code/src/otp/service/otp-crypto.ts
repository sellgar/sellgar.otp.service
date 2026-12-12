import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class OtpCrypto {
  private readonly key: string;

  constructor(config: ConfigService) {
    this.key = config.getOrThrow<string>('OTP_HMAC_KEY');
    if (Buffer.byteLength(this.key) < 32)
      throw new Error('OTP_HMAC_KEY must contain at least 32 bytes');
  }

  createRequestId(): string {
    return randomBytes(32).toString('base64url');
  }

  createCode(): string {
    return randomInt(1_000_000).toString().padStart(6, '0');
  }

  recipientKey(channel: string, recipient: string): string {
    return this.mac(['recipient', channel, recipient]);
  }

  codeMac(requestId: string, code: string): string {
    return this.mac(['code', requestId, code]);
  }

  matches(requestId: string, code: string, expected: string): boolean {
    const supplied = Buffer.from(this.codeMac(requestId, code), 'hex');
    const stored = Buffer.from(expected, 'hex');
    return supplied.length === stored.length && timingSafeEqual(supplied, stored);
  }

  private mac(parts: string[]): string {
    return createHmac('sha256', this.key).update(JSON.stringify(parts)).digest('hex');
  }
}
