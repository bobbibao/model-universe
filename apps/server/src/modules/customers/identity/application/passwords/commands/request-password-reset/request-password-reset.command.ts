import { Command } from '@nestjs/cqrs';
import type { MailLocale } from '../../../accounts/ports/account-mailer.interface.js';

/** Someone forgot the password: a link goes to the email address when it has an active account. */
export class RequestPasswordResetCommand extends Command<void> {
  constructor(
    readonly email: string,
    readonly locale: MailLocale,
  ) {
    super();
  }
}
