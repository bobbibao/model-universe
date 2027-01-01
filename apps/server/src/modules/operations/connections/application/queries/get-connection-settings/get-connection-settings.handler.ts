import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { AUTHORIZATION_SERVER, type IAuthorizationServer } from '../../ports/authorization-server.interface.js';
import {
  CONNECTION_SWITCH_REPOSITORY,
  type IConnectionSwitchRepository,
  SWITCH_NAMES,
} from '../../ports/connection-switch.repository.interface.js';
import { CONNECTION_REPOSITORY, type IConnectionRepository } from '../../ports/connection.repository.interface.js';
import { GetConnectionSettingsQuery, type IConnectionSettings } from './get-connection-settings.query.js';

@QueryHandler(GetConnectionSettingsQuery)
export class GetConnectionSettingsHandler implements IQueryHandler<GetConnectionSettingsQuery> {
  constructor(
    @Inject(AUTHORIZATION_SERVER) private readonly server: IAuthorizationServer,
    @Inject(CONNECTION_SWITCH_REPOSITORY) private readonly switches: IConnectionSwitchRepository,
    @Inject(CONNECTION_REPOSITORY) private readonly connections: IConnectionRepository,
  ) {}

  async execute(): Promise<IConnectionSettings> {
    const [switches, customerCount] = await Promise.all([
      Promise.all(SWITCH_NAMES.map((name) => this.switches.read(name))),
      this.connections.countPeople('shop'),
    ]);
    return { isConfigured: this.server.isConfigured, switches, customerCount };
  }
}
