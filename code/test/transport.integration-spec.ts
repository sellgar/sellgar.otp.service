import { randomBytes } from 'node:crypto';

import { INestApplication } from '@nestjs/common';
import { ClientProxy, ClientProxyFactory, Transport } from '@nestjs/microservices';
import { firstValueFrom, timeout } from 'rxjs';
import { DataSource } from 'typeorm';

import { createOtpApplication } from '../src/bootstrap';
import { OtpDatabaseOptions } from '../src/database/otp-database.options';
import { HealthController } from '../src/health/health.controller';
import { OtpCrypto } from '../src/otp/service/otp-crypto';

const integration = process.env.OTP_RMQ_INTEGRATION === 'true' ? describe : describe.skip;
integration('OTP RabbitMQ request/reply', () => {
  const schema = `otp_rmq_${randomBytes(8).toString('hex')}`;
  const previousEnv = { ...process.env };
  let app: INestApplication;
  let client: ClientProxy;
  let source: DataSource;
  let address: string;

  beforeAll(async () => {
    process.env.OTP_DATABASE_SCHEMA = schema;
    process.env.OTP_HMAC_KEY = 'rmq-test-only-key-'.repeat(4);
    process.env.AMQP_OTP_SRV_COMMAND_QUEUE = schema;
    source = new DataSource(OtpDatabaseOptions.create(process.env));
    await source.initialize();
    await source.query(`CREATE SCHEMA "${schema}"`);
    await source.runMigrations();
    app = await createOtpApplication();
    jest.spyOn(app.get(OtpCrypto), 'createCode').mockReturnValue('000123');
    await app.listen(0, '127.0.0.1');
    address = await app.getUrl();
    client = ClientProxyFactory.create({
      transport: Transport.RMQ,
      options: {
        urls: [
          {
            hostname: process.env.AMQP_HOSTNAME!,
            port: Number(process.env.AMQP_PORT),
            username: process.env.AMQP_USERNAME!,
            password: process.env.AMQP_PASSWORD!,
          },
        ],
        queue: schema,
        queueOptions: { durable: true },
      },
    });
    await client.connect();
  });

  afterAll(async () => {
    jest.restoreAllMocks();
    await client?.close();
    await app?.close();
    if (source?.isInitialized) {
      await source.query(`DROP SCHEMA "${schema}" CASCADE`);
      await source.destroy();
    }
    process.env = previousEnv;
  });

  function command(cmd: string, payload: unknown) {
    return firstValueFrom(client.send({ cmd }, payload).pipe(timeout(5000)));
  }

  it('issues, checks and consumes using the real transport', async () => {
    const issued = await command('otp.issue', { channel: 'email', recipient: 'rmq@example.org' });
    expect(issued.status).toBe('issued');
    expect(issued.requestId).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(issued).not.toHaveProperty('code');
    expect(await command('otp.verify', { requestId: issued.requestId, code: '000123' })).toEqual({
      status: 'verified',
    });
    expect(await command('otp.verify', { requestId: issued.requestId, code: '000123' })).toEqual({
      status: 'already_used',
    });
  });

  it('applies the global DTO pipe and rejects unknown properties', async () => {
    await expect(
      command('otp.issue', { channel: 'email', recipient: 'bad', injected: true }),
    ).rejects.toMatchObject({ statusCode: 400 });
    await expect(
      command('otp.verify', { requestId: 'a'.repeat(43), code: 123456 }),
    ).rejects.toMatchObject({ statusCode: 400 });
    await expect(
      command('otp.issue', { channel: 'email', recipient: 'bad' }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('has operational readiness but no business HTTP endpoints', async () => {
    expect((await fetch(`${address}/health`)).status).toBe(200);
    expect((await fetch(`${address}/otp/issue`, { method: 'POST' })).status).toBe(404);
    expect((await fetch(`${address}/otp/verify`, { method: 'POST' })).status).toBe(404);
    app.get(HealthController).setConsumerConnected(false);
    expect((await fetch(`${address}/health`)).status).toBe(503);
  });
});
