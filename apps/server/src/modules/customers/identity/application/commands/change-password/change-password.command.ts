import { Command } from '@nestjs/cqrs';

/** A signed-in person replaces the password; their sessions go on. */
export class ChangePasswordCommand extends Command<void> {
  constructor(
    readonly userId: number,
    readonly oldPassword: string,
    readonly newPassword: string,
  ) {
    super();
  }
}
