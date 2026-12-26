import { Command } from '@nestjs/cqrs';

/** Starts the sale of this week when the rule is on and the week has none yet. Safe to repeat. */
export class RunWeeklySaleCommand extends Command<void> {}
