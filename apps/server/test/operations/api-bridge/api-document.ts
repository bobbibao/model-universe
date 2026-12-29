import { NestFactory } from '@nestjs/core';
import type { OpenAPIObject } from '@nestjs/swagger';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { vi } from 'vitest';

/** Loading the whole app takes long while other tests run beside it. */
export const LOAD_TIMEOUT_MS = 90_000;

/** The document of the real app, without a database: preview mode creates no provider. */
export const readApiDocument = async (): Promise<OpenAPIObject> => {
  vi.stubEnv('DATABASE_URL', 'postgres://unused');
  vi.stubEnv('REDIS_URL', 'redis://unused');
  vi.stubEnv('SHOP_PUBLIC_URL', 'https://shop.example');
  const { AppModule } = await import('../../../src/app.module.js');
  const { createApiDocument } = await import('#platform/http/api-document.js');
  const { configureHttpApp } = await import('#platform/http/configure-http-app.js');
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { preview: true, logger: false });
  configureHttpApp(app);
  return createApiDocument(app);
};
