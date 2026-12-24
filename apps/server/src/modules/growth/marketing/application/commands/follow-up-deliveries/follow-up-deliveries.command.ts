import { Command } from '@nestjs/cqrs';

/** The minute job: stops what a platform did not confirm, and settles what a crash left half sent. */
export class FollowUpDeliveriesCommand extends Command<void> {}
