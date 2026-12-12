import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateOtp1797110000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE otp_recipients (
        recipient_key char(64) PRIMARY KEY,
        window_started_at timestamptz NOT NULL,
        issued_count integer NOT NULL DEFAULT 0 CHECK (issued_count >= 0),
        failed_count integer NOT NULL DEFAULT 0 CHECK (failed_count >= 0),
        last_issued_at timestamptz
      );
      CREATE TABLE otp_challenges (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        request_id varchar(43) NOT NULL UNIQUE,
        recipient_key char(64) NOT NULL REFERENCES otp_recipients(recipient_key),
        code_mac char(64) NOT NULL,
        status varchar(16) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'verified', 'expired', 'exhausted')),
        attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
        max_attempts integer NOT NULL CHECK (max_attempts > 0 AND attempts <= max_attempts),
        created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
        expires_at timestamptz NOT NULL,
        verified_at timestamptz,
        CHECK (expires_at > created_at)
      );
      CREATE INDEX otp_challenges_expires_idx ON otp_challenges (expires_at);
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE otp_challenges; DROP TABLE otp_recipients;');
  }
}
