import { type INestApplication, VersioningType } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { requestIdOf } from '../context/request-id.js';

/**
 * Routes are `/api/v1/...`. URLs registered at providers never change, so their controllers are unversioned:
 * `@Controller({ path: 'payments/payos', version: VERSION_NEUTRAL })`.
 */
export const configureHttpApp = (app: INestApplication): void => {
  app.use(helmet());
  // Before the body parser, so that a refused body is answered with an id too.
  app.use((request: Request, response: Response, next: NextFunction) => {
    response.setHeader('X-Request-Id', requestIdOf(request));
    next();
  });
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
};
