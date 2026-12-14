import { randomBytes } from 'node:crypto';

import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';

import { OtpDatabaseOptions } from '../src/database/otp-database.options';
import { OtpRepository } from '../src/otp/repository/otp.repository';
import { OtpCrypto } from '../src/otp/service/otp-crypto';
import { OtpPolicy } from '../src/otp/service/otp-policy';

const integration = process.env.OTP_INTEGRATION === 'true' ? describe : describe.skip;
integration.each(['false', 'true'])('PostgreSQL OTP persistence (development mode %s)', (mode) => {
  const schema = `otp_test_${randomBytes(8).toString('hex')}`;
  const crypto = new OtpCrypto(
    new ConfigService({ OTP_HMAC_KEY: 'integration-only-key-'.repeat(3) }),
  );
  const policy = new OtpPolicy(new ConfigService({ OTP_DEVELOPMENT_MODE: mode }));
  const acceptedCode = mode === 'true' ? '000000' : '000123';
  let source: DataSource;
  let repository: OtpRepository;

  beforeAll(async () => {
    const options = OtpDatabaseOptions.create({ ...process.env, OTP_DATABASE_SCHEMA: schema });
    source = new DataSource(options);
    await source.initialize();
    await source.query(`CREATE SCHEMA "${schema}"`);
    await source.runMigrations();
    expect(await source.runMigrations()).toHaveLength(0);
    jest.spyOn(crypto, 'createCode').mockReturnValue('000123');
  });

  beforeEach(async () => {
    await source.query('TRUNCATE otp_challenges, otp_recipients RESTART IDENTITY');
    repository = new OtpRepository(source, crypto, policy);
  });

  afterAll(async () => {
    jest.restoreAllMocks();
    if (source?.isInitialized) {
      await source.query(`DROP SCHEMA "${schema}" CASCADE`);
      await source.destroy();
    }
  });

  async function issue(recipient = 'test@example.org') {
    const result = await repository.issue({ channel: 'email', recipient });
    if (result.status !== 'issued') throw new Error('Expected an issued challenge');
    return result;
  }

  it('stores only MACs and returns neither the code nor internal database ID', async () => {
    const result = await issue();
    expect(Object.keys(result).sort()).toEqual(['expiresAt', 'requestId', 'retryAt', 'status']);
    const [row] = await source.query('SELECT * FROM otp_challenges');
    expect(row.request_id).toBe(result.requestId);
    expect(row.id).not.toBe(result.requestId);
    expect(row.code_mac).toMatch(/^[a-f0-9]{64}$/);
    expect(Object.values(row)).not.toContain('000123');
    expect(Object.values(row)).not.toContain('test@example.org');
  });

  it('accepts once and preserves the consumed result after repository recreation', async () => {
    const result = await issue();
    expect(await repository.verify({ requestId: result.requestId, code: acceptedCode })).toEqual({
      status: 'verified',
    });
    const restarted = new OtpRepository(source, crypto, policy);
    expect(await restarted.verify({ requestId: result.requestId, code: acceptedCode })).toEqual({
      status: 'already_used',
    });
  });

  it('accepts the generated code in both modes', async () => {
    const result = await issue();
    expect(await repository.verify({ requestId: result.requestId, code: '000123' })).toEqual({
      status: 'verified',
    });
  });

  it('gates the universal code by configuration and counts other wrong codes', async () => {
    const result = await issue();
    expect(await repository.verify({ requestId: result.requestId, code: '999999' })).toEqual({
      status: 'invalid_code',
    });
    expect(await repository.verify({ requestId: result.requestId, code: '000000' })).toEqual({
      status: mode === 'true' ? 'verified' : 'invalid_code',
    });
    const [row] = await source.query('SELECT attempts, status FROM otp_challenges');
    expect(row).toEqual({
      attempts: mode === 'true' ? 1 : 2,
      status: mode === 'true' ? 'verified' : 'pending',
    });
  });

  it('allows exactly one success under concurrent correct checks', async () => {
    const result = await issue();
    const results = await Promise.all(
      Array.from({ length: 12 }, () =>
        repository.verify({ requestId: result.requestId, code: acceptedCode }),
      ),
    );
    expect(results.filter((item) => item.status === 'verified')).toHaveLength(1);
    expect(results.filter((item) => item.status === 'already_used')).toHaveLength(11);
  });

  it('does not lose wrong attempts under concurrency or exceed the budget', async () => {
    const result = await issue();
    await Promise.all(
      Array.from({ length: 12 }, () =>
        repository.verify({ requestId: result.requestId, code: '000124' }),
      ),
    );
    expect(await repository.verify({ requestId: result.requestId, code: acceptedCode })).toEqual({
      status: 'attempts_exceeded',
    });
    const [row] = await source.query('SELECT attempts, status FROM otp_challenges');
    expect(row).toEqual({ attempts: 5, status: 'exhausted' });
    const [limit] = await source.query('SELECT failed_count FROM otp_recipients');
    expect(limit.failed_count).toBe(5);
  });

  it('expires pending codes using database time', async () => {
    const result = await issue();
    await source.query(
      "UPDATE otp_challenges SET created_at = clock_timestamp() - interval '20 minutes', expires_at = clock_timestamp() - interval '1 minute'",
    );
    expect(await repository.verify({ requestId: result.requestId, code: acceptedCode })).toEqual({
      status: 'expired',
    });
    const [limit] = await source.query('SELECT failed_count FROM otp_recipients');
    expect(limit.failed_count).toBe(0);
  });

  it('returns not_found for an unknown request', async () => {
    expect(
      await repository.verify({ requestId: crypto.createRequestId(), code: acceptedCode }),
    ).toEqual({ status: 'not_found' });
  });

  it('serializes concurrent issuance for the same recipient', async () => {
    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        repository.issue({ channel: 'email', recipient: 'test@example.org' }),
      ),
    );
    expect(results.filter((item) => item.status === 'issued')).toHaveLength(1);
    expect(results.filter((item) => item.status === 'rate_limited')).toHaveLength(7);
  });

  it('keeps different recipients independent', async () => {
    await issue();
    expect((await issue('other@example.org')).status).toBe('issued');
  });

  it('does not reset shared failed attempts when issuing another challenge', async () => {
    const first = await issue();
    await repository.verify({ requestId: first.requestId, code: '999999' });
    await source.query(
      "UPDATE otp_recipients SET last_issued_at = clock_timestamp() - interval '2 minutes'",
    );
    const next = await issue();
    expect(next.requestId).not.toBe(first.requestId);
    const [limit] = await source.query('SELECT issued_count, failed_count FROM otp_recipients');
    expect(limit).toEqual({ issued_count: 2, failed_count: 1 });
  });

  it('enforces shared failure limits across challenges', async () => {
    const result = await issue();
    await source.query('UPDATE otp_recipients SET failed_count = 20');
    expect(await repository.verify({ requestId: result.requestId, code: acceptedCode })).toEqual({
      status: 'rate_limited',
    });
    await source.query(
      "UPDATE otp_recipients SET last_issued_at = clock_timestamp() - interval '2 minutes'",
    );
    expect(
      (await repository.issue({ channel: 'email', recipient: 'test@example.org' })).status,
    ).toBe('rate_limited');
  });

  it('enforces the hourly issue limit even after the cooldown', async () => {
    await issue();
    await source.query(
      "UPDATE otp_recipients SET issued_count = 5, last_issued_at = clock_timestamp() - interval '2 minutes'",
    );
    expect(
      (await repository.issue({ channel: 'email', recipient: 'test@example.org' })).status,
    ).toBe('rate_limited');
  });

  it('resets elapsed recipient windows without resetting challenge attempt limits', async () => {
    const result = await issue();
    await source.query(
      "UPDATE otp_recipients SET failed_count = 20, issued_count = 5, last_issued_at = clock_timestamp() - interval '2 hours', window_started_at = clock_timestamp() - interval '2 hours'",
    );
    expect(await repository.verify({ requestId: result.requestId, code: acceptedCode })).toEqual({
      status: 'verified',
    });
    expect((await issue()).status).toBe('issued');
  });
});
