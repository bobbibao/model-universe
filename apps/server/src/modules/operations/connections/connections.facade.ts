import { Inject, Injectable } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { RemoveEndedRecordsCommand } from './application/commands/remove-ended-records/remove-ended-records.command.js';
import { AUTHORIZATION_SERVER, type IAuthorizationServer } from './application/ports/authorization-server.interface.js';
import { ConnectionChecker } from './application/services/connection.checker.js';
import type { SwitchName } from './application/ports/connection-switch.repository.interface.js';
import type { Audience, ConnectionScope } from './domain/connection-scope.js';
import { findApplication } from './domain/known-application.policy.js';

/** Who asks: an application in the name of an admin, or of a customer. */
export interface IApplicationAtWork {
  readonly connectionId: number;
  readonly audience: Audience;
  readonly userId: number;
  readonly application: string;
  readonly scopes: readonly ConnectionScope[];
}

export interface IConnectedApplication extends IApplicationAtWork {
  readonly clientId: string;
  /** Of the token. */
  readonly expiresAt: Date;
  readonly connectionExpiresAt: Date;
}

const nameOf = (clientId: string): string => findApplication(clientId)?.name ?? clientId;

/** What the endpoint for applications and the worker may ask of connections. */
@Injectable()
export class ConnectionsFacade {
  /** The addresses applications connect to. A token is good for one of them. */
  readonly resources: Readonly<Record<Audience, string>>;
  readonly issuers: Readonly<Record<Audience, string>>;

  constructor(
    @Inject(AUTHORIZATION_SERVER) private readonly server: IAuthorizationServer,
    private readonly checker: ConnectionChecker,
    private readonly commandBus: CommandBus,
  ) {
    this.resources = server.resources;
    this.issuers = server.issuers;
  }

  /** Whether the owner has this open. */
  isOn(name: SwitchName): Promise<boolean> {
    return this.checker.isOn(name);
  }

  /** `null` when the token opens nothing now, or another endpoint. */
  async verify(token: string, audience: Audience): Promise<IConnectedApplication | null> {
    const found = await this.server.findAccessToken(token);
    const connection = found?.audience === audience ? await this.checker.use(found.grantId) : null;
    if (!found || !connection) return null;
    const { id: connectionId, userId, clientId, expiresAt: connectionExpiresAt } = connection.props;
    const { expiresAt } = found;
    const scopes = connection.openScopes.filter((scope) => found.scopes.includes(scope));
    const application = nameOf(clientId);
    return { connectionId, audience, userId, clientId, application, scopes, expiresAt, connectionExpiresAt };
  }

  /** For what the application left for a person to decide; `null` when it may do nothing now. */
  async find(connectionId: number): Promise<IApplicationAtWork | null> {
    const connection = await this.checker.find(connectionId);
    if (!connection) return null;
    const { audience, userId, clientId } = connection.props;
    return { connectionId, audience, userId, application: nameOf(clientId), scopes: connection.openScopes };
  }

  /** The hourly clean-up. */
  removeEndedRecords(): Promise<void> {
    return this.commandBus.execute(new RemoveEndedRecordsCommand());
  }
}
