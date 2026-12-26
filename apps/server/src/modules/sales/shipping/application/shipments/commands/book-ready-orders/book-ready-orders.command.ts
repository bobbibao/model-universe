import { Command } from '@nestjs/cqrs';

/** The minute job: when the admin wants it, orders that are confirmed and paid get their waybills by themselves. */
export class BookReadyOrdersCommand extends Command<void> {}
