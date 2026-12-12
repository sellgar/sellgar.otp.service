import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';

import { AppModule } from './app.module';
import { RpcHttpExceptionFilter } from './common/rpc-http-exception.filter';
import { HealthController } from './health/health.controller';

export async function createOtpApplication() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      validationError: { target: false, value: false },
    }),
  );
  app.useGlobalFilters(new RpcHttpExceptionFilter());
  const config = app.get(ConfigService);
  const consumer = app.connectMicroservice<MicroserviceOptions>(
    {
      transport: Transport.RMQ,
      options: {
        urls: [
          {
            hostname: config.getOrThrow('AMQP_HOSTNAME'),
            port: Number(config.get('AMQP_PORT', 5672)),
            username: config.getOrThrow('AMQP_USERNAME'),
            password: config.getOrThrow('AMQP_PASSWORD'),
          },
        ],
        queue: config.getOrThrow('AMQP_OTP_SRV_COMMAND_QUEUE'),
        queueOptions: { durable: true },
        persistent: true,
      },
    },
    { inheritAppConfig: true },
  );
  consumer.status.subscribe((status) =>
    app
      .get(HealthController)
      .setConsumerConnected(status === 'connected' || status === 'unblocked'),
  );
  await app.init();
  await app.startAllMicroservices();
  return app;
}
