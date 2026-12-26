import { Command } from '@nestjs/cqrs';

/** The background job: moves contracts past their due date, and reminds customers before it. */
export class FollowDueDatesCommand extends Command<void> {}
