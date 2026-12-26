import { Command } from '@nestjs/cqrs';

/** The minute job: ends holds past their deadline and reminds customers before it. */
export class FollowDeadlinesCommand extends Command<void> {}
