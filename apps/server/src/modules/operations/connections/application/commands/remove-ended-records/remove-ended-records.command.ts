import { Command } from '@nestjs/cqrs';

export class RemoveEndedRecordsCommand extends Command<void> {}
