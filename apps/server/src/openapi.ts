import 'reflect-metadata';
import { writeFile } from 'node:fs/promises';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { stringify } from 'yaml';
import { AppModule } from './app.module.js';
import { createApiDocument } from '#platform/http/api-document.js';
import { configureHttpApp } from '#platform/http/configure-http-app.js';

const target = new URL('../../../../packages/contracts/openapi/shop-api.yaml', import.meta.url);

// Preview mode reads the controllers without creating them, so no database or Redis is needed.
const app = await NestFactory.create<NestExpressApplication>(AppModule, { preview: true, logger: ['error', 'warn'] });
configureHttpApp(app);
await writeFile(target, stringify(createApiDocument(app), { sortMapEntries: true, lineWidth: 0 }));
await app.close();
