import { z } from 'zod';
import { pageQueryFields } from '#platform/http/request.schema.js';
import { TASK_STATUSES } from '../../application/actions/ports/agent-task.repository.interface.js';

export const listAgentTasksSchema = z.object({ ...pageQueryFields, status: z.enum(TASK_STATUSES).optional() });
export type ListAgentTasksDto = z.output<typeof listAgentTasksSchema>;

/** Taking a task back belongs to the agent. */
export const setAgentTaskStatusSchema = z.object({ status: z.enum(['OPEN', 'DONE']) });
export type SetAgentTaskStatusDto = z.output<typeof setAgentTaskStatusSchema>;

export const agentTaskPageResponseSchema = z.object({
  items: z.array(
    z.object({
      id: z.int(),
      title: z.string(),
      assigneeRole: z.string(),
      description: z.string().nullable(),
      dueAt: z.iso.datetime().nullable(),
      status: z.enum(TASK_STATUSES),
      createdAt: z.iso.datetime(),
    }),
  ),
  page: z.int(),
  perPage: z.int(),
  total: z.int(),
});
