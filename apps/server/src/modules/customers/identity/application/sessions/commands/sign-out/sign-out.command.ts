import { Command } from '@nestjs/cqrs';

/** Ends one session; the other devices of the person stay signed in. */
export class SignOutCommand extends Command<void> {
  constructor(readonly sessionToken: string) {
    super();
  }
}
