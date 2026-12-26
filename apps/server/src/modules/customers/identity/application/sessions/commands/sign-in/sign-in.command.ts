import { Command } from '@nestjs/cqrs';
import type { IOpenedSession } from '../../services/session.opener.js';

/** Someone enters email and password in the shop. */
export class SignInCommand extends Command<IOpenedSession> {
  constructor(
    readonly email: string,
    readonly password: string,
    readonly sourceIp: string,
  ) {
    super();
  }
}
