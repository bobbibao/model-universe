import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { ADMIN_COOKIE, SHOP_COOKIE } from '../auth/session-cookies.js';
import { apiErrorSchema } from './api-error.schema.js';

/** The OpenAPI document of every route: `pnpm contracts` writes it to packages/contracts, nothing serves it. */
export const createApiDocument = (app: INestApplication): OpenAPIObject =>
  SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('Model Universe shop API')
      .setVersion('1')
      .addServer('/')
      .addCookieAuth(SHOP_COOKIE, undefined, SHOP_COOKIE)
      .addCookieAuth(ADMIN_COOKIE, undefined, ADMIN_COOKIE)
      .addGlobalResponse({ status: 'default', description: 'Any error.', standardSchema: apiErrorSchema })
      .build(),
  );
