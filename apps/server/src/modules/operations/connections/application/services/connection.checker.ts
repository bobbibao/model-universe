import { Inject, Injectable } from '@nestjs/common';
import { IdentityFacade } from '../../../../customers/identity/index.js';
import type { Connection } from '../../domain/connection.entity.js';
import {
  CONNECTION_SWITCH_REPOSITORY,
  type IConnectionSwitchRepository,
  type SwitchName,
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

  async isOn(name: SwitchName): Promise<boolean> {
    return (await this.switches.read(name)).isOn;
  }

  /** For something that waits for a person: the application itself is not there. */
  find(connectionId: number): Promise<Connection | null> {
    return this.ifOpen(this.connections.find(connectionId));
  }

  /** `null` when this connection opens nothing now. */
  private async ifOpen(found: Promise<Connection | null>): Promise<Connection | null> {
    const connection = await found;
    if (!connection) return null;
    const { userId, audience } = connection.props;
    const [isOn, sessionVersion] = await Promise.all([
      this.isOn(audience),
      this.identity.findSessionVersion(userId, audience),
    ]);
    if (!isOn) return null;
    return connection.isOpen(sessionVersion, new Date()) ? connection : null;
  }

  /** The same for an application that is at work, which keeps the connection from ending unused. */
  async use(grantId: string): Promise<Connection | null> {
    const connection = await this.ifOpen(this.connections.findByGrant(grantId));
    if (connection) await this.connections.markUsed(connection.props.id, new Date());
    return connection;
  }
}
