import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { IdentityFacade } from '../../../../../customers/identity/index.js';
import { findApplication } from '../../../domain/known-application.policy.js';
import { AUTHORIZATION_SERVER, type IAuthorizationServer } from '../../ports/authorization-server.interface.js';
import {
  CONNECTION_SWITCH_REPOSITORY,
  type IConnectionSwitchRepository,
} from '../../ports/connection-switch.repository.interface.js';
import { CONNECTION_REPOSITORY, type IConnectionRepository } from '../../ports/connection.repository.interface.js';
import { GetConnectionsQuery, type IConnectionsView } from './get-connections.query.js';

@QueryHandler(GetConnectionsQuery)
export class GetConnectionsHandler implements IQueryHandler<GetConnectionsQuery> {
  constructor(
    @Inject(AUTHORIZATION_SERVER) private readonly server: IAuthorizationServer,
    @Inject(CONNECTION_SWITCH_REPOSITORY) private readonly switches: IConnectionSwitchRepository,
    @Inject(CONNECTION_REPOSITORY) private readonly connections: IConnectionRepository,
    private readonly identity: IdentityFacade,
  ) {}

  async execute({ actor: { userId, isOwner } }: GetConnectionsQuery): Promise<IConnectionsView> {
    const [state, listed] = await Promise.all([
      this.switches.read(),
      this.connections.listNotEnded(isOwner ? undefined : userId),
    ]);
    const userIds = [...new Set(listed.map(({ props }) => props.userId))];
    const versions = new Map(
      await Promise.all(userIds.map(async (id) => [id, await this.identity.findAdminSessionVersion(id)] as const)),
    );
    const names = await this.identity.namesOf(userIds);
    const now = new Date();
    return {
      ...state,
      isConfigured: this.server.isConfigured,
      connections: listed
        .filter((connection) => connection.isOpen(versions.get(connection.props.userId) ?? null, now))
        .map(({ props: { id, clientId, returnHost, scopes, createdAt, expiresAt, lastUsedAt, userId: ofUserId } }) => ({
          ...{ id, returnHost, scopes, createdAt, expiresAt, lastUsedAt },
          application: findApplication(clientId)?.name ?? clientId,
          allowedBy: names.get(ofUserId) ?? `#${ofUserId}`,
        })),
    };
  }
}
