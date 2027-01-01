import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { IdentityFacade } from '../../../../../customers/identity/index.js';
import { findApplication } from '../../../domain/known-application.policy.js';
import { CONNECTION_REPOSITORY, type IConnectionRepository } from '../../ports/connection.repository.interface.js';
import { GetConnectionsQuery, type IConnectionView } from './get-connections.query.js';

@QueryHandler(GetConnectionsQuery)
export class GetConnectionsHandler implements IQueryHandler<GetConnectionsQuery> {
  constructor(
    @Inject(CONNECTION_REPOSITORY) private readonly connections: IConnectionRepository,
    private readonly identity: IdentityFacade,
  ) {}

  async execute({ audience, userId }: GetConnectionsQuery): Promise<readonly IConnectionView[]> {
    const listed = await this.connections.listNotEnded(audience, userId);
    const userIds = [...new Set(listed.map(({ props }) => props.userId))];
    const versions = new Map(
      await Promise.all(userIds.map(async (id) => [id, await this.identity.findSessionVersion(id, audience)] as const)),
    );
    const names = await this.identity.namesOf(userIds);
    const now = new Date();
    return listed
      .filter((connection) => connection.isOpen(versions.get(connection.props.userId) ?? null, now))
      .map(({ props: { id, clientId, returnHost, scopes, blockedScopes, userId: ofUserId, ...times } }) => ({
        ...{ id, returnHost, scopes, blockedScopes },
        ...{ createdAt: times.createdAt, expiresAt: times.expiresAt, lastUsedAt: times.lastUsedAt },
        application: findApplication(clientId)?.name ?? clientId,
        allowedBy: names.get(ofUserId) ?? `#${ofUserId}`,
      }));
  }
}
