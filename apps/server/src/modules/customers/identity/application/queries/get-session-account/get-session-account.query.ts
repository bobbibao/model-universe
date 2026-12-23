import { Query } from '@nestjs/cqrs';
import type { IAccount } from '../../../domain/account.js';
import type { SessionAudience } from '../../../domain/session.js';

/** Who is signed in with this session token; `null` when the session ended or the account is locked. */
export class GetSessionAccountQuery extends Query<IAccount | null> {
  constructor(
    readonly sessionToken: string,
    readonly audience: SessionAudience,
  ) {
    super();
  }
}
