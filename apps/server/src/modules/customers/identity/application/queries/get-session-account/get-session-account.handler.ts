import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { IAccount } from '../../../domain/account.js';
import { hashSessionToken } from '../../../domain/session.js';
import { type ISessionRepository, SESSION_REPOSITORY } from '../../ports/session.repository.interface.js';
import { GetSessionAccountQuery } from './get-session-account.query.js';

@QueryHandler(GetSessionAccountQuery)
export class GetSessionAccountHandler implements IQueryHandler<GetSessionAccountQuery> {
  constructor(@Inject(SESSION_REPOSITORY) private readonly sessions: ISessionRepository) {}

  execute({ sessionToken, audience }: GetSessionAccountQuery): Promise<IAccount | null> {
    return this.sessions.findAccount(hashSessionToken(sessionToken), audience);
  }
}
