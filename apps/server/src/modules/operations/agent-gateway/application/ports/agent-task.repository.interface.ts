import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';

export const TASK_STATUSES = ['OPEN', 'DONE', 'CANCELLED'] as const;
export type AgentTaskStatus = (typeof TASK_STATUSES)[number];

export interface INewAgentTask {
  readonly title: string;
  readonly assigneeRole: string;
  readonly description: string | null;
  readonly dueAt: Date | null;
  readonly agentActionId: number;
}

export interface IAgentTaskView extends Omit<INewAgentTask, 'agentActionId'> {
  readonly id: number;
  readonly status: AgentTaskStatus;
  readonly createdAt: Date;
}

export interface IAgentTaskSearch extends IPageRequest {
  readonly status?: AgentTaskStatus | undefined;
}

export interface IAgentTaskRepository {
  add(task: INewAgentTask, transaction: ITransaction): Promise<number>;
  /** Open ones first, then the latest. */
  search(search: IAgentTaskSearch): Promise<IPage<IAgentTaskView>>;
  /** Not one the agent took back; answers what it is now, `null` when it does not exist. */
  setStatus(id: number, status: 'OPEN' | 'DONE'): Promise<AgentTaskStatus | null>;
  /** Only while it is open; answers what it is now, `null` when it does not exist. */
  cancel(
    id: number,
    transaction: ITransaction,
  ): Promise<{ readonly isCancelled: boolean; readonly status: string } | null>;
}

export const AGENT_TASK_REPOSITORY = Symbol('AGENT_TASK_REPOSITORY');
