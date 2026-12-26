import { Inject, Injectable } from '@nestjs/common';
import type { Account } from '../../../domain/accounts/account.entity.js';
import {
  createSessionToken,
  hashSessionToken,
  type SessionAudience,
  sessionExpiry,
} from '../../../domain/sessions/session.policy.js';
import { type ISessionRepository, SESSION_REPOSITORY } from '../ports/session.repository.interface.js';

export interface IOpenedSession {
  readonly account: Account;
  readonly sessionToken: string;
  readonly expiresAt: Date;
}

/** The last step of every way to sign in. */
@Injectable()
export class SessionOpener {
  constructor(@Inject(SESSION_REPOSITORY) private readonly sessions: ISessionRepository) {}

  /** `sessionVersion` is the account's when the person proved who they are. */
  async open(account: Account, sessionVersion: number, audience: SessionAudience): Promise<IOpenedSession> {
    const sessionToken = createSessionToken();
    const expiresAt = sessionExpiry(new Date());
    await this.sessions.add({
      tokenHash: hashSessionToken(sessionToken),
      audience,
      userId: account.props.id,
      sessionVersion,
      expiresAt,
    });
    return { account, sessionToken, expiresAt };
  }
}
