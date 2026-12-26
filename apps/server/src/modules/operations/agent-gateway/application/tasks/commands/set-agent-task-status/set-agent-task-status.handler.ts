import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import { AGENT_TASK_REPOSITORY, type IAgentTaskRepository } from '../../ports/agent-task.repository.interface.js';
import { SetAgentTaskStatusCommand } from './set-agent-task-status.command.js';

@CommandHandler(SetAgentTaskStatusCommand)
export class SetAgentTaskStatusHandler implements ICommandHandler<SetAgentTaskStatusCommand> {
  constructor(@Inject(AGENT_TASK_REPOSITORY) private readonly tasks: IAgentTaskRepository) {}

  async execute({ taskId, status }: SetAgentTaskStatusCommand): Promise<void> {
    const now = await this.tasks.setStatus(taskId, status);
    if (now === null) throw new NotFoundError('The task was not found.');
    if (now === 'CANCELLED') throw new ConflictError('The agent took this task back.', { reason: 'TASK_CANCELLED' });
  }
}
