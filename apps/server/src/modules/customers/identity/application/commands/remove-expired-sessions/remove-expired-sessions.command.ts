import { Command } from '@nestjs/cqrs';

export class RemoveExpiredSessionsCommand extends Command<void> {}
