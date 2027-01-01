import { type INestApplication, Injectable } from '@nestjs/common';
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

/** The same document for the running api, made when somebody first asks: that takes a third of a second. */
@Injectable()
export class ApiDocument {
  private app: INestApplication | undefined;
  private document: OpenAPIObject | undefined;

  /** Whoever starts the api calls it once; Nest gives the application itself to nobody. */
  describe(app: INestApplication): void {
    this.app = app;
  }

  read(): OpenAPIObject {
    if (!this.app) throw new Error('Nobody told ApiDocument which application it describes.');
    return (this.document ??= createApiDocument(this.app));
  }
}
