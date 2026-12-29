import { Inject, Injectable } from '@nestjs/common';
import { IdentityFacade } from '../../../../customers/identity/index.js';
import type { Connection } from '../../domain/connection.entity.js';
import {
  CONNECTION_SWITCH_REPOSITORY,
  type IConnectionSwitchRepository,
} from '../ports/connection-switch.repository.interface.js';
import { CONNECTION_REPOSITORY, type IConnectionRepository } from '../ports/connection.repository.interface.js';

/** Looks everything up again for every use, so that a withdrawal, a lost role or the switch counts at once. */
@Injectable()
export class ConnectionChecker {
  constructor(
    @Inject(CONNECTION_REPOSITORY) private readonly connections: IConnectionRepository,
    @Inject(CONNECTION_SWITCH_REPOSITORY) private readonly switches: IConnectionSwitchRepository,
    private readonly identity: IdentityFacade,
  ) {}

  async isOn(): Promise<boolean> {
    return (await this.switches.read()).isOn;
  }

  /** `null` when this connection opens nothing now. */
  private async findOpen(grantId: string): Promise<Connection | null> {
    const [isOn, connection] = await Promise.all([this.isOn(), this.connections.findByGrant(grantId)]);
    if (!isOn || !connection) return null;
    const sessionVersion = await this.identity.findAdminSessionVersion(connection.props.userId);
    return connection.isOpen(sessionVersion, new Date()) ? connection : null;
  }

  /** The same for an application that is at work, which keeps the connection from ending unused. */
  async use(grantId: string): Promise<Connection | null> {
    const connection = await this.findOpen(grantId);
    if (connection) await this.connections.markUsed(connection.props.id, new Date());
    return connection;
  }
}
