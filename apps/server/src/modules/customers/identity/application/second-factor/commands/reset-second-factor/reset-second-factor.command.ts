import { Command } from '@nestjs/cqrs';

/** The owner helps somebody who lost the phone and the recovery codes: they set up a new app at the next sign-in. */
export class ResetSecondFactorCommand extends Command<void> {
  constructor(
    readonly userId: number,
    readonly actorUserId: number,
    readonly ownerEmail: string | undefined,
  ) {
    super();
  }
}
