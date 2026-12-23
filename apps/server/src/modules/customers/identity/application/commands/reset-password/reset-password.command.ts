import { Command } from '@nestjs/cqrs';

/** The link from the email sets a new password and signs the account out everywhere. */
export class ResetPasswordCommand extends Command<void> {
  constructor(
    readonly token: string,
    readonly password: string,
  ) {
    super();
  }
}
