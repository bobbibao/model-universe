import { Command } from '@nestjs/cqrs';

/** The daily job: the assistant learns answers from what its models kept saying. */
export class TeachAssistantCommand extends Command<void> {}
