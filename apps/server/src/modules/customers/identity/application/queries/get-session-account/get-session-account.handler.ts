import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { Account } from '../../../domain/account.entity.js';
import { hashSessionToken } from '../../../domain/session.policy.js';
import { type ISessionRepository, SESSION_REPOSITORY } from '../../ports/session.repository.interface.js';
import { GetSessionAccountQuery } from './get-session-account.query.js';

@QueryHandler(GetSessionAccountQuery)
export class GetSessionAccountHandler implements IQueryHandler<GetSessionAccountQuery> {
  constructor(@Inject(SESSION_REPOSITORY) private readonly sessions: ISessionRepository) {}

  execute({ sessionToken, audience }: GetSessionAccountQuery): Promise<Account | null> {
    return this.sessions.findAccount(hashSessionToken(sessionToken), audience);
  }
}
