import { Command } from '@nestjs/cqrs';

/** The job every few minutes: the agent hears which of its answers helped. */
export class TellOutcomesCommand extends Command<void> {}
