import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

@Controller('health')
export class HealthController {
  private consumerConnected = false;

  constructor(@InjectDataSource() private readonly source: DataSource) {}

  setConsumerConnected(connected: boolean): void {
    this.consumerConnected = connected;
  }

  @Get()
  async get() {
    if (!this.consumerConnected)
      throw new ServiceUnavailableException('Otp command consumer is unavailable');
    try {
      await this.source.query('SELECT 1');
    } catch {
      throw new ServiceUnavailableException('OTP database is unavailable');
    }
    return { service: 'otp_srv', status: 'ok' };
  }
}
