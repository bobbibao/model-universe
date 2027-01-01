import 'reflect-metadata';
import { setDefaultResultOrder } from 'node:dns';
import { NestFactory } from '@nestjs/core';
import { NativeLogger } from 'nestjs-pino';
import { WorkerModule } from './worker.module.js';

// payOS payouts accept only an allowlisted IPv4 address.
setDefaultResultOrder('ipv4first');

const app = await NestFactory.createApplicationContext(WorkerModule, { bufferLogs: true });
app.useLogger(app.get(NativeLogger));
app.enableShutdownHooks();
