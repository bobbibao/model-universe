import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { hashSessionToken } from '../../../../domain/sessions/session.policy.js';
import {
  type IActiveSession,
  type ISessionRepository,
  SESSION_REPOSITORY,
} from '../../ports/session.repository.interface.js';
import { GetActiveSessionQuery } from './get-active-session.query.js';

@QueryHandler(GetActiveSessionQuery)
export class GetActiveSessionHandler implements IQueryHandler<GetActiveSessionQuery> {
  constructor(@Inject(SESSION_REPOSITORY) private readonly sessions: ISessionRepository) {}

  execute({ sessionToken, audience }: GetActiveSessionQuery): Promise<IActiveSession | null> {
    return this.sessions.find(hashSessionToken(sessionToken), audience);
  }
}
