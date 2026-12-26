import { Command } from '@nestjs/cqrs';

/** The minute job: unpaid orders whose deadline passed, and requests staff left unanswered. Paid orders never. */
export class CancelOverdueOrdersCommand extends Command<void> {}
