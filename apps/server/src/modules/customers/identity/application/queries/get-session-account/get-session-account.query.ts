import { Query } from '@nestjs/cqrs';
import type { Account } from '../../../domain/account.entity.js';
import type { SessionAudience } from '../../../domain/session.policy.js';

/** Who is signed in with this session token; `null` when the session ended or the account is locked. */
export class GetSessionAccountQuery extends Query<Account | null> {
  constructor(
    readonly sessionToken: string,
    readonly audience: SessionAudience,
  ) {
    super();
  }
}
