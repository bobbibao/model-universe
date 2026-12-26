import { Command } from '@nestjs/cqrs';

/** Points for a complete profile, once per member. Safe to repeat. */
export class RewardProfileCommand extends Command<void> {
  constructor(readonly userId: number) {
    super();
  }
}
