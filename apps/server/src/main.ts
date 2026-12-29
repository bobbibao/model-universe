import 'reflect-metadata';
import { setDefaultResultOrder } from 'node:dns';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { NativeLogger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import type { Env } from '#platform/config/env.schema.js';
import { ApiDocument } from '#platform/http/api-document.js';
import { configureHttpApp } from '#platform/http/configure-http-app.js';

// payOS payouts accept only an allowlisted IPv4 address.
setDefaultResultOrder('ipv4first');

const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
app.useLogger(app.get(NativeLogger));
app.enableShutdownHooks();
configureHttpApp(app);
app.get(ApiDocument).describe(app);
await app.listen(app.get<ConfigService<Env, true>>(ConfigService).get('PORT', { infer: true }));
