import { Command } from '@nestjs/cqrs';
import type { IOpenedSession } from '../../services/session.opener.js';

/** Someone signs in at the admin site; without `code` the refusal says what is still needed. */
export class SignInAdminCommand extends Command<IOpenedSession> {
  constructor(
    readonly email: string,
    readonly password: string,
    readonly code: string | undefined,
    readonly sourceIp: string,
  ) {
    super();
  }
}
