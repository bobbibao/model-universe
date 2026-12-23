import { Command } from '@nestjs/cqrs';

/** The minute job of the worker: money the shop owes for cancelled records, back to the accounts that paid it. */
export class RefundAllToSourceCommand extends Command<void> {}
