import { type MiddlewareConsumer, Module, type NestModule, RequestMethod } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import type { Env } from '#platform/config/env.schema.js';
import { PublicWebReader } from '#platform/http/public-web.reader.js';
import { WELL_KNOWN_PATHS } from '#platform/http/well-known-paths.js';
import { IdentityModule } from '../../customers/identity/index.js';
import { AllowConnectionHandler } from './application/commands/allow-connection/allow-connection.handler.js';
import { ChangeScopesHandler } from './application/commands/change-scopes/change-scopes.handler.js';
import { RefuseConnectionHandler } from './application/commands/refuse-connection/refuse-connection.handler.js';
import { RemoveEndedRecordsHandler } from './application/commands/remove-ended-records/remove-ended-records.handler.js';
import { SwitchConnectionsHandler } from './application/commands/switch-connections/switch-connections.handler.js';
import { WithdrawConnectionHandler } from './application/commands/withdraw-connection/withdraw-connection.handler.js';
import { AUTHORIZATION_SERVER } from './application/ports/authorization-server.interface.js';
import { CONNECTION_SWITCH_REPOSITORY } from './application/ports/connection-switch.repository.interface.js';
import { CONNECTION_REPOSITORY } from './application/ports/connection.repository.interface.js';
import { GetConnectionRequestHandler } from './application/queries/get-connection-request/get-connection-request.handler.js';
import { GetConnectionSettingsHandler } from './application/queries/get-connection-settings/get-connection-settings.handler.js';
import { GetConnectionsHandler } from './application/queries/get-connections/get-connections.handler.js';
import { ConnectionRequestReader } from './application/services/connection-request.reader.js';
import { ConnectionChecker } from './application/services/connection.checker.js';
import { ConnectionsFacade } from './connections.facade.js';
import {
  AUTHORIZATION_OPTIONS,
  type IAuthorizationOptions,
} from './infrastructure/oidc/authorization-options.interface.js';
import { AuthorizationServer } from './infrastructure/oidc/authorization.server.js';
import { ConnectionSettingModel } from './infrastructure/persistence/connection-setting.model.js';
import { ConnectionSwitchRepository } from './infrastructure/persistence/connection-switch.repository.js';
import { ConnectionModel } from './infrastructure/persistence/connection.model.js';
import { ConnectionRepository } from './infrastructure/persistence/connection.repository.js';
import { OauthRecordModel } from './infrastructure/persistence/oauth-record.model.js';
import { OauthRecordRepository } from './infrastructure/persistence/oauth-record.repository.js';
import { AdminConnectionRequestController } from './presentation/admin/admin-connection-request.controller.js';
import { AdminConnectionController } from './presentation/admin/admin-connection.controller.js';
import { ConnectionRequestController } from './presentation/customer/connection-request.controller.js';
import { ConnectionController } from './presentation/customer/connection.controller.js';
import { AuthorizationServerController } from './presentation/oauth/authorization-server.controller.js';
import { ConnectionSwitchMiddleware } from './presentation/oauth/connection-switch.middleware.js';

/** Everything of it that a visitor could find, the endpoints of `admin-mcp` and `account-mcp` included. */
const ADDRESSES = [...WELL_KNOWN_PATHS, 'oauth/{*path}', 'mcp/admin', 'mcp/account'];

/** Applications of other companies that work with the shop in the name of an admin or a customer: who they are and what they may. */
@Module({
  imports: [
    CqrsModule,
    IdentityModule,
    SequelizeModule.forFeature([ConnectionModel, ConnectionSettingModel, OauthRecordModel]),
  ],
  controllers: [
    AuthorizationServerController,
    AdminConnectionController,
    AdminConnectionRequestController,
    ConnectionController,
    ConnectionRequestController,
  ],
  providers: [
    { provide: AUTHORIZATION_SERVER, useClass: AuthorizationServer },
    { provide: CONNECTION_REPOSITORY, useClass: ConnectionRepository },
    { provide: CONNECTION_SWITCH_REPOSITORY, useClass: ConnectionSwitchRepository },
    {
      provide: AUTHORIZATION_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): IAuthorizationOptions => {
        const key: string | undefined = config.get('CONNECTIONS_KEY', { infer: true });
        const sites = {
          admin: config.get('ADMIN_PUBLIC_URL', { infer: true }),
          shop: config.get('SHOP_PUBLIC_URL', { infer: true }),
        };
        return { sites, key: key ?? null };
      },
    },
    OauthRecordRepository,
    PublicWebReader,
    ConnectionChecker,
    ConnectionRequestReader,
    AllowConnectionHandler,
    RefuseConnectionHandler,
    WithdrawConnectionHandler,
    ChangeScopesHandler,
    SwitchConnectionsHandler,
    RemoveEndedRecordsHandler,
    GetConnectionsHandler,
    GetConnectionSettingsHandler,
    GetConnectionRequestHandler,
    ConnectionsFacade,
  ],
  exports: [ConnectionsFacade],
})
export class ConnectionsModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(ConnectionSwitchMiddleware)
      .forRoutes(...ADDRESSES.map((path) => ({ path, method: RequestMethod.ALL })));
  }
}
