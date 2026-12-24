import type { ITransaction } from '#common/application/unit-of-work.interface.js';

export interface INewAgentTask {
  readonly title: string;
  readonly assigneeRole: string;
  readonly description: string | null;
  readonly dueAt: Date | null;
  readonly agentActionId: number;
}

export interface IAgentTaskRepository {
  add(task: INewAgentTask, transaction: ITransaction): Promise<number>;
  /** Only while it is open; answers what it is now, `null` when it does not exist. */
  cancel(
    id: number,
    transaction: ITransaction,
  ): Promise<{ readonly isCancelled: boolean; readonly status: string } | null>;
}

export const AGENT_TASK_REPOSITORY = Symbol('AGENT_TASK_REPOSITORY');
