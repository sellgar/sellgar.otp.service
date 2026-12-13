import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class OtpPolicy {
  readonly developmentMode: boolean;
  readonly ttlSeconds: number;
  readonly maxAttempts: number;
  readonly issueCooldownSeconds: number;
  readonly maxIssuesPerHour: number;
  readonly maxFailuresPerHour: number;

  constructor(config: ConfigService) {
    const developmentMode = config.get<string>('OTP_DEVELOPMENT_MODE', 'false');
    if (developmentMode !== 'true' && developmentMode !== 'false') {
      throw new Error('Invalid configuration: OTP_DEVELOPMENT_MODE');
    }
    this.developmentMode = developmentMode === 'true';

    this.ttlSeconds = this.integer(config, 'OTP_TTL_SECONDS', 600, 60, 600);
    this.maxAttempts = this.integer(config, 'OTP_MAX_ATTEMPTS', 5, 1, 10);
    this.issueCooldownSeconds = this.integer(config, 'OTP_ISSUE_COOLDOWN_SECONDS', 60, 1, 3600);
    this.maxIssuesPerHour = this.integer(config, 'OTP_MAX_ISSUES_PER_HOUR', 5, 1, 100);
    this.maxFailuresPerHour = this.integer(config, 'OTP_MAX_FAILURES_PER_HOUR', 20, 1, 100);
  }

  private integer(
    config: ConfigService,
    name: string,
    fallback: number,
    min: number,
    max: number,
  ): number {
    const value = Number(config.get(name, fallback));
    if (!Number.isSafeInteger(value) || value < min || value > max) {
      throw new Error(`Invalid configuration: ${name}`);
    }
    return value;
  }
}
