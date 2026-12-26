import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { UnavailableError } from '#common/domain/errors.js';
import { NotificationsFacade } from '../../../../notifications/index.js';
import type { IAgentOutcome } from '../agent-order.js';
import type { IAgentAnswer, IAgentRequest } from '../../../domain/actions/agent-request.js';
import { AgentRefusedError } from '../../../domain/actions/agent-refused.error.js';
import {
  AGENT_ACTION_REPOSITORY,
  type IAgentActionRepository,
  INCIDENT_PREFIX,
} from '../ports/agent-action.repository.interface.js';
import {
  AGENT_SETTINGS_REPOSITORY,
  type IAgentSettingsRepository,
} from '../../settings/ports/agent-settings.repository.interface.js';

/** Another request has the key: rolls everything back, and the answer of the other one is given. */
class KeyTaken extends Error {}
class PreviewFinished extends Error {}

/** Applies a request once per Idempotency-Key and keeps who allowed it, what it did and how to take it back. */
@Injectable()
export class ActionRecorder {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(AGENT_ACTION_REPOSITORY) private readonly actions: IAgentActionRepository,
    @Inject(AGENT_SETTINGS_REPOSITORY) private readonly settings: IAgentSettingsRepository,
    private readonly notifications: NotificationsFacade,
  ) {}

  /**
   * The answer the key has already, or the one `apply` gives. A retry never needs its grant again and never meets the
   * rules in a shop it changed itself.
   */
  async once(request: IAgentRequest, apply: () => Promise<IAgentAnswer>): Promise<IAgentAnswer> {
    const known = await this.replay(request);
    if (known) return known;
    try {
      return await apply();
    } catch (error) {
      const answer = error instanceof KeyTaken ? await this.replay(request) : null;
      if (answer) return answer;
      throw error;
    }
  }

  /** Commits the work with its record, or neither. */
  record(
    request: IAgentRequest,
    work: (transaction: ITransaction, agentActionId: number, now: Date) => Promise<IAgentOutcome>,
  ): Promise<IAgentAnswer> {
    return this.unitOfWork.run(async (transaction) => {
      const id = await this.open(request, transaction);
      return this.close(id, request, await work(transaction, id, new Date()), transaction);
    });
  }

  /** The same work and the same checks, but nothing stays and the key is not used. */
  async preview(request: IAgentRequest, work: Parameters<ActionRecorder['record']>[1]): Promise<IAgentAnswer> {
    let detail = '';
    try {
      await this.record({ ...request, idempotencyKey: `dry-run:${randomUUID()}` }, async (...context) => {
        ({ detail } = await work(...context));
        throw new PreviewFinished();
      });
    } catch (error) {
      if (!(error instanceof PreviewFinished)) throw error;
    }
    return { ref: 'dry-run', detail: `dry run: ${detail}` };
  }

  async open(request: IAgentRequest, transaction: ITransaction): Promise<number> {
    const id = await this.actions.open(request, transaction);
    if (id === null) throw new KeyTaken('The Idempotency-Key is in use.');
    return id;
  }

  async close(
    id: number,
    request: IAgentRequest,
    { detail, ...outcome }: IAgentOutcome,
    transaction: ITransaction,
    status: 'pending' | 'applied' = 'applied',
  ): Promise<IAgentAnswer> {
    const { context, traceId, endpoint, idempotencyKey } = request;
    const answer = { ref: `agent-action-${id}`, detail };
    await this.actions.close(id, answer, { context, traceId, status, ...outcome }, transaction);
    if (outcome.writeClass === 'protective') {
      if (context.actionId?.startsWith(INCIDENT_PREFIX))
        await this.settings.demote(outcome.capabilities, `incident ${context.actionId} (${endpoint})`, transaction);
      await this.notifications.noticeAdmins(
        {
          subject:
            outcome.adminId === undefined
              ? 'Agent đã thực hiện một thao tác bảo vệ'
              : `Quản trị viên #${outcome.adminId} đã hoàn tác một thao tác của Agent`,
          message: `Thao tác: ${endpoint}\nKết quả: ${detail}\nMã yêu cầu: ${idempotencyKey}`,
          severity: 'warning',
          dedupeKey: `protective:${idempotencyKey}`,
          isAlwaysSent: true,
        },
        transaction,
      );
    }
    return answer;
  }

  private async replay({ idempotencyKey, requestHash }: IAgentRequest): Promise<IAgentAnswer | null> {
    const action = await this.actions.find(idempotencyKey);
    if (!action || action.status === 'failed') return null;
    if (action.requestHash !== requestHash)
      throw new AgentRefusedError('conflict', 'Idempotency-Key was already used with a different payload');
    if (action.isRunning)
      throw new UnavailableError('The request with this Idempotency-Key is still running.', { isRetryable: true });
    if (action.status === 'pending') return null;
    return action.answer;
  }
}
