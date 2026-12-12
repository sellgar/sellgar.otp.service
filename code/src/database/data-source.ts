import { existsSync } from 'node:fs';

import { DataSource } from 'typeorm';

import { OtpDatabaseOptions } from './otp-database.options';

if (existsSync('.env')) process.loadEnvFile('.env');
export default new DataSource(OtpDatabaseOptions.create(process.env));
