import { createHash } from 'node:crypto';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ForbiddenError, InvalidRequestError } from '#common/domain/errors.js';
import { connectionAllowedEvent } from '#events/connections.events.js';
import { IdentityFacade } from '../../../../../customers/identity/index.js';
import { Connection, type INewConnection } from '../../../domain/connection.entity.js';
import { AUTHORIZATION_SERVER, type IAuthorizationServer } from '../../ports/authorization-server.interface.js';
import { CONNECTION_REPOSITORY, type IConnectionRepository } from '../../ports/connection.repository.interface.js';
import { ConnectionRequestReader } from '../../services/connection-request.reader.js';
import { AllowConnectionCommand } from './allow-connection.command.js';

/** One request gives one connection, however often somebody presses the button. */
const grantOf = (requestId: string): string => createHash('sha256').update(`connection:${requestId}`).digest('hex');

@CommandHandler(AllowConnectionCommand)
export class AllowConnectionHandler implements ICommandHandler<AllowConnectionCommand> {
  constructor(
    private readonly requests: ConnectionRequestReader,
    private readonly identity: IdentityFacade,
    @Inject(AUTHORIZATION_SERVER) private readonly server: IAuthorizationServer,
    @Inject(CONNECTION_REPOSITORY) private readonly connections: IConnectionRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  async execute({ requestId, audience, scopes, userId, browser }: AllowConnectionCommand): Promise<string> {
    const { request, application } = await this.requests.read(requestId, audience, browser);
    if (scopes.length === 0 || scopes.some((scope) => !request.scopes.includes(scope)))
      throw new InvalidRequestError('The application did not ask for this.', { reason: 'CONNECTION_SCOPES' });
    const sessionVersion = await this.identity.findSessionVersion(userId, audience);
    if (sessionVersion === null) throw new ForbiddenError('This account may not allow a connection.');

    const grantId = grantOf(request.id);
    if (await this.connections.findByGrant(grantId)) return request.continueTo;
    const returnHost = new URL(request.returnAddress).host;
    const { clientId } = request;
    const connection = Connection.allow(
      { grantId, audience, userId, sessionVersion, clientId, returnHost, scopes },
      new Date(),
    );
    // First of the two: tokens of a grant without a connection open nothing, so a failure in between is harmless.
    await this.server.allow(request, connection, browser);
    await this.save(connection, application.name);
    return request.continueTo;
  }

  private async save(connection: INewConnection, application: string): Promise<void> {
    const { userId, audience, returnHost, scopes } = connection;
    const facts = { application, audience, returnHost, scopes: [...scopes] };
    await this.unitOfWork.run(async (transaction) => {
      const connectionId = await this.connections.add(connection, transaction);
      if (connectionId === null) return;
      await this.events.publish([connectionAllowedEvent.of({ connectionId, userId, ...facts })], { transaction });
      await this.auditLog.record(
        {
          ...{ actorUserId: userId, action: 'connections.allow', details: facts },
          ...{ entityType: 'connection', entityId: connectionId },
        },
        transaction,
      );
    });
  }
}
