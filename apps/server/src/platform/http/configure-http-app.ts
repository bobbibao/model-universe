import { RequestMethod, VersioningType } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { requestIdOf } from '../context/request-id.js';
import { WELL_KNOWN_PATHS } from './well-known-paths.js';

/**
 * Routes are `/api/v1/...`. URLs registered at providers never change, so their controllers are unversioned:
 * `@Controller({ path: 'payments/payos', version: VERSION_NEUTRAL })`.
 */
export const configureHttpApp = (app: NestExpressApplication): void => {
  // The visitor's address is the one the proxies inside our private network name; the limits per address need it.
  app.set('trust proxy', ['loopback', 'linklocal', 'uniquelocal']);
  app.use(helmet());
  // Before the body parser, so that a refused body is answered with an id too.
  app.use((request: Request, response: Response, next: NextFunction) => {
    response.setHeader('X-Request-Id', requestIdOf(request));
    next();
  });
  // A market report of the agent with 500 prices is larger than the 100 kB that are usual.
  app.useBodyParser('json', { limit: '2mb' });
  app.setGlobalPrefix('api', { exclude: WELL_KNOWN_PATHS.map((path) => ({ path, method: RequestMethod.GET })) });
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
};
