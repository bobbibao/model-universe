import { Command } from '@nestjs/cqrs';
import type { IGoogleChallenge } from '../../../../domain/google-sign-in/google-sign-in.policy.js';
import type { IOpenedSession } from '../../../sessions/services/session.opener.js';

/** Google sent the browser back to the shop. */
export class FinishGoogleSignInCommand extends Command<IOpenedSession> {
  constructor(
    /** What the browser kept; `null` when it did not start here or took too long. */
    readonly challenge: IGoogleChallenge | null,
    readonly state: string,
    readonly code: string,
  ) {
    super();
  }
}
