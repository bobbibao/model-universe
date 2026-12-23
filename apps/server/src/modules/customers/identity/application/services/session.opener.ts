import { Inject, Injectable } from '@nestjs/common';
import type { IAccount } from '../../domain/account.js';
import { createSessionToken, hashSessionToken, type SessionAudience, sessionExpiry } from '../../domain/session.js';
import { type ISessionRepository, SESSION_REPOSITORY } from '../ports/session.repository.interface.js';

export interface IOpenedSession {
  readonly account: IAccount;
  readonly sessionToken: string;
  readonly expiresAt: Date;
}

/** The last step of every way to sign in. */
@Injectable()
export class SessionOpener {
  constructor(@Inject(SESSION_REPOSITORY) private readonly sessions: ISessionRepository) {}

  /** `sessionVersion` is the account's when the person proved who they are. */
  async open(account: IAccount, sessionVersion: number, audience: SessionAudience): Promise<IOpenedSession> {
    const sessionToken = createSessionToken();
    const expiresAt = sessionExpiry(new Date());
    await this.sessions.add({
      tokenHash: hashSessionToken(sessionToken),
      audience,
      userId: account.id,
      sessionVersion,
      expiresAt,
    });
    return { account, sessionToken, expiresAt };
  }
}
