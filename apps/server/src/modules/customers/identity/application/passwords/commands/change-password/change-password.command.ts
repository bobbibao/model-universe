import { Command } from '@nestjs/cqrs';

/** A signed-in person replaces the password; the sessions of every other browser end. */
export class ChangePasswordCommand extends Command<void> {
  constructor(
    readonly userId: number,
    readonly oldPassword: string,
    readonly newPassword: string,
    /** The sessions of the browser that asks. */
    readonly sessionTokens: readonly string[],
    readonly sourceIp: string,
  ) {
    super();
  }
}
