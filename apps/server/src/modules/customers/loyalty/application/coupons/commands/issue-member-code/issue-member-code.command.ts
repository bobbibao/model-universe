import { Command } from '@nestjs/cqrs';

/** Gives a customer the member code with the terms of today, or stops it while the shop has no member offer. Safe to repeat. */
export class IssueMemberCodeCommand extends Command<void> {
  constructor(readonly userId: number) {
    super();
  }
}
