import { Command } from '@nestjs/cqrs';

/** Somebody finished a task of the agent, or opens it again. */
export class SetAgentTaskStatusCommand extends Command<void> {
  constructor(
    readonly taskId: number,
    readonly status: 'OPEN' | 'DONE',
  ) {
    super();
  }
}
