import { Inject, Injectable } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { RemoveEndedRecordsCommand } from './application/commands/remove-ended-records/remove-ended-records.command.js';
import { AUTHORIZATION_SERVER, type IAuthorizationServer } from './application/ports/authorization-server.interface.js';
import { ConnectionChecker } from './application/services/connection.checker.js';
import type { ConnectionScope } from './domain/connection-scope.js';
import { findApplication } from './domain/known-application.policy.js';

/** Who asks: an application in the name of an admin. */
export interface IConnectedApplication {
  readonly connectionId: number;
  readonly userId: number;
  readonly clientId: string;
  readonly application: string;
  readonly scopes: readonly ConnectionScope[];
  /** Of the token. */
  readonly expiresAt: Date;
  readonly connectionExpiresAt: Date;
}

/** What the endpoint for applications and the worker may ask of connections. */
@Injectable()
export class ConnectionsFacade {
  /** The address applications connect to, and the only one a token is good for. */
  readonly resource: string;
  readonly issuer: string;

  constructor(
    @Inject(AUTHORIZATION_SERVER) private readonly server: IAuthorizationServer,
    private readonly checker: ConnectionChecker,
    private readonly commandBus: CommandBus,
  ) {
    this.resource = server.resource;
    this.issuer = server.issuer;
  }

  /** `null` when the token opens nothing now. */
  async verify(token: string): Promise<IConnectedApplication | null> {
    const found = await this.server.findAccessToken(token);
    const connection = found && (await this.checker.use(found.grantId));
    if (!connection) return null;
    const { id: connectionId, userId, clientId, expiresAt: connectionExpiresAt } = connection.props;
    const { scopes, expiresAt } = found;
    const application = findApplication(clientId)?.name ?? clientId;
    return { connectionId, userId, clientId, application, scopes, expiresAt, connectionExpiresAt };
  }

  /** The hourly clean-up. */
  removeEndedRecords(): Promise<void> {
    return this.commandBus.execute(new RemoveEndedRecordsCommand());
  }
}
