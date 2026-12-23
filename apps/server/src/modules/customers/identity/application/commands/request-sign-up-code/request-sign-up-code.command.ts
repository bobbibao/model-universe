import { Command } from '@nestjs/cqrs';

/** Step 1 of signing up: a one-time code goes to the email address. */
export class RequestSignUpCodeCommand extends Command<void> {
  constructor(readonly email: string) {
    super();
  }
}
