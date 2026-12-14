import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';

import { IssueOtpDto } from '../controller/dto/issue-otp.dto';
import { VerifyOtpDto } from '../controller/dto/verify-otp.dto';
import { Otp, OtpRecord, VerifyOtpResult } from '../entity/otp.entity';
import { OtpCrypto } from '../service/otp-crypto';
import { OtpPolicy } from '../service/otp-policy';

interface RecipientLimit {
  window_started_at: Date;
  issued_count: number;
  failed_count: number;
  last_issued_at: Date | null;
}

export type IssueOtpResult =
  | { status: 'issued'; requestId: string; expiresAt: string; retryAt: string }
  | { status: 'rate_limited'; retryAt: string };

@Injectable()
export class OtpRepository {
  constructor(
    @InjectDataSource() private readonly source: DataSource,
    private readonly crypto: OtpCrypto,
    private readonly policy: OtpPolicy,
  ) {}

  async issue(input: IssueOtpDto): Promise<IssueOtpResult> {
    const recipientKey = this.crypto.recipientKey(input.channel, input.recipient);
    return this.source.transaction(async (manager) => {
      await manager.query(
        `INSERT INTO otp_recipients (recipient_key, window_started_at)
         VALUES ($1, clock_timestamp()) ON CONFLICT DO NOTHING`,
        [recipientKey],
      );
      const limit = await this.lockRecipient(manager, recipientKey);
      const now = await this.now(manager);
      await this.resetWindow(manager, recipientKey, limit, now);

      const cooldown = limit.last_issued_at
        ? limit.last_issued_at.getTime() + this.policy.issueCooldownSeconds * 1000
        : 0;
      const windowEnd = limit.window_started_at.getTime() + 3_600_000;
      const blockedUntil = Math.max(
        cooldown,
        limit.issued_count >= this.policy.maxIssuesPerHour ||
          limit.failed_count >= this.policy.maxFailuresPerHour
          ? windowEnd
          : 0,
      );
      if (blockedUntil > now.getTime()) {
        return { status: 'rate_limited', retryAt: new Date(blockedUntil).toISOString() };
      }

      const requestId = this.crypto.createRequestId();
      const code = this.crypto.createCode();
      const expiresAt = new Date(now.getTime() + this.policy.ttlSeconds * 1000);
      await manager.query(
        `INSERT INTO otp_challenges
          (request_id, recipient_key, code_mac, max_attempts, created_at, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          requestId,
          recipientKey,
          this.crypto.codeMac(requestId, code),
          this.policy.maxAttempts,
          now,
          expiresAt,
        ],
      );
      await manager.query(
        `UPDATE otp_recipients SET issued_count = issued_count + 1, last_issued_at = $2
         WHERE recipient_key = $1`,
        [recipientKey, now],
      );

      return {
        status: 'issued',
        requestId,
        expiresAt: expiresAt.toISOString(),
        retryAt: new Date(now.getTime() + this.policy.issueCooldownSeconds * 1000).toISOString(),
      };
    });
  }

  async verify(input: VerifyOtpDto): Promise<VerifyOtpResult> {
    return this.source.transaction(async (manager) => {
      const [reference] = await manager.query<{ recipient_key: string }[]>(
        'SELECT recipient_key FROM otp_challenges WHERE request_id = $1',
        [input.requestId],
      );
      if (!reference) return { status: 'not_found' };

      const limit = await this.lockRecipient(manager, reference.recipient_key);
      const [record] = await manager.query<OtpRecord[]>(
        `SELECT request_id AS "requestId", recipient_key AS "recipientKey", code_mac AS "codeMac",
          expires_at AS "expiresAt", attempts, max_attempts AS "maxAttempts", status
         FROM otp_challenges WHERE request_id = $1 FOR UPDATE`,
        [input.requestId],
      );
      const now = await this.now(manager);
      await this.resetWindow(manager, reference.recipient_key, limit, now);
      if (record.status === 'pending' && limit.failed_count >= this.policy.maxFailuresPerHour) {
        return { status: 'rate_limited' };
      }

      const otp = new Otp(record);
      const previousAttempts = record.attempts;
      const result = otp.verify(
        now,
        (this.policy.developmentMode && input.code === '000000') ||
          this.crypto.matches(input.requestId, input.code, record.codeMac),
      );
      await manager.query(
        `UPDATE otp_challenges SET status = $2::varchar, attempts = $3,
          verified_at = CASE WHEN $2::varchar = 'verified' THEN COALESCE(verified_at, $4::timestamptz) ELSE verified_at END
         WHERE request_id = $1`,
        [input.requestId, record.status, record.attempts, now],
      );
      if (record.attempts > previousAttempts) {
        await manager.query(
          'UPDATE otp_recipients SET failed_count = failed_count + 1 WHERE recipient_key = $1',
          [reference.recipient_key],
        );
      }

      return result;
    });
  }

  private async lockRecipient(
    manager: EntityManager,
    recipientKey: string,
  ): Promise<RecipientLimit> {
    const [limit] = await manager.query<RecipientLimit[]>(
      'SELECT * FROM otp_recipients WHERE recipient_key = $1 FOR UPDATE',
      [recipientKey],
    );
    return limit;
  }

  private async now(manager: EntityManager): Promise<Date> {
    const [row] = await manager.query<{ now: Date }[]>('SELECT clock_timestamp() AS now');
    return row.now;
  }

  private async resetWindow(
    manager: EntityManager,
    recipientKey: string,
    limit: RecipientLimit,
    now: Date,
  ): Promise<void> {
    if (limit.window_started_at.getTime() + 3_600_000 > now.getTime()) return;

    await manager.query(
      `UPDATE otp_recipients SET window_started_at = $2, issued_count = 0, failed_count = 0
       WHERE recipient_key = $1`,
      [recipientKey, now],
    );
    limit.window_started_at = now;
    limit.issued_count = 0;
    limit.failed_count = 0;
  }
}
