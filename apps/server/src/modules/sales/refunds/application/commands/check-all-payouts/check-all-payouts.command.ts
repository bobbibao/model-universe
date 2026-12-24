import { Command } from '@nestjs/cqrs';

/** The minute job of the worker: payouts whose outcome payOS had not reported yet. */
export class CheckAllPayoutsCommand extends Command<void> {}
