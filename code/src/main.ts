import 'reflect-metadata';

import { ConfigService } from '@nestjs/config';

import { createOtpApplication } from './bootstrap';

async function main(): Promise<void> {
  const app = await createOtpApplication();
  await app.listen(Number(app.get(ConfigService).get('PORT', 8080)));
}

void main();
