import { DataSource } from 'typeorm';

import { HealthController } from './health.controller';

describe('OTP readiness', () => {
  const source = { query: jest.fn(async () => []) };
  it('requires the RabbitMQ consumer', async () => {
    const health = new HealthController(source as unknown as DataSource);
    await expect(health.get()).rejects.toThrow('consumer is unavailable');
    health.setConsumerConnected(true);
    await expect(health.get()).resolves.toEqual({ service: 'otp_srv', status: 'ok' });
    health.setConsumerConnected(false);
    await expect(health.get()).rejects.toThrow('consumer is unavailable');
  });
});
