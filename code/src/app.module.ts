import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';

import { OtpDatabaseOptions } from './database/otp-database.options';
import { HealthController } from './health/health.controller';
import { OtpController } from './otp/controller/otp.controller';
import { OtpRepository } from './otp/repository/otp.repository';
import { OtpCrypto } from './otp/service/otp-crypto';
import { OtpPolicy } from './otp/service/otp-policy';
import { OtpService } from './otp/service/otp.service';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' }),
    TypeOrmModule.forRootAsync({ useFactory: () => OtpDatabaseOptions.create(process.env) }),
  ],
  controllers: [OtpController, HealthController],
  providers: [OtpRepository, OtpCrypto, OtpPolicy, OtpService],
})
export class AppModule {}
