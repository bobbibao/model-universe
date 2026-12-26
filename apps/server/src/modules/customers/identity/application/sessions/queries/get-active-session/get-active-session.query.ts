import { Query } from '@nestjs/cqrs';
import type { SessionAudience } from '../../../../domain/sessions/session.policy.js';
import type { IActiveSession } from '../../ports/session.repository.interface.js';

/** Who is signed in with this session token; `null` when the session ended or the account is locked. */
export class GetActiveSessionQuery extends Query<IActiveSession | null> {
  constructor(
    readonly sessionToken: string,
    readonly audience: SessionAudience,
  ) {
    super();
  }
}
