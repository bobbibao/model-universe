import { Command } from '@nestjs/cqrs';

/** Ends the unpaid checkouts whose time is over, also when no page is open that would ask. */
export class ExpireCheckoutsCommand extends Command<void> {}
