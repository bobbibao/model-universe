import { Command } from '@nestjs/cqrs';

/** A signed-in admin enters the password again before something that needs it, such as a large approval. */
export class StepUpCommand extends Command<Date> {
  constructor(
    readonly sessionToken: string,
    readonly password: string,
    readonly sourceIp: string,
  ) {
    super();
  }
}
