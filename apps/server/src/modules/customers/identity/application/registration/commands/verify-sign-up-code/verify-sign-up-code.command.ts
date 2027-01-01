import { Command } from '@nestjs/cqrs';

/** Step 2 of signing up: the code from the email, for a token that allows step 3. */
export class VerifySignUpCodeCommand extends Command<{ readonly registrationToken: string }> {
  constructor(
    readonly email: string,
    readonly code: string,
  ) {
    super();
  }
}
