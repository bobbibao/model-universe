import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IAgentOutcome } from '../agent-order.js';
import type { IAgentAnswer, IAgentRequest } from '../../../domain/actions/agent-request.js';
import type { AgentUndo } from '../agent-undo.js';
import type { WriteClass } from '../../../domain/approvals/approval.policy.js';

/**
 * `pending`: written here, and a platform still has to follow; after five minutes nobody works on it any more. `failed`:
 * the platform refused. The key of both can be used again.
 */
export type AgentActionStatus = 'pending' | 'applied' | 'reverted' | 'failed';

export interface IAgentActionRecord {
  readonly id: number;
  readonly endpoint: string;
  readonly requestHash: string;
  readonly status: AgentActionStatus;
  readonly answer: IAgentAnswer;
  readonly undo: AgentUndo | null;
  readonly revertedByKey: string | null;
  /** Pending, and the request that wrote it can still be running. */
  readonly isRunning: boolean;
}

/** For the admins: who allowed what, and what came of it. */
export interface IAgentActionView extends Omit<IAgentActionRecord, 'requestHash' | 'undo' | 'isRunning'> {
  readonly idempotencyKey: string;
  /** It is in force and has a way back. */
  readonly canRevert: boolean;
  readonly revertedAt: Date | null;
  readonly threadId: string | null;
  readonly runId: string | null;
  readonly optionId: string | null;
  readonly actionId: string | null;
  readonly stepNo: number | null;
  readonly writeClass: string | null;
  readonly approvalMode: string | null;
  readonly approverUserId: number | null;
  readonly grantJti: string | null;
  readonly riskTier: string | null;
  readonly policyVersion: string | null;
  readonly modelProfile: string | null;
  readonly promptVersion: string | null;
  readonly traceId: string | null;
  readonly createdAt: Date;
}

export interface IAgentActionAudit extends Pick<IAgentRequest, 'context' | 'traceId'>, Omit<IAgentOutcome, 'detail'> {
  readonly status: 'pending' | 'applied';
}

export interface IAgentActionSearch extends IPageRequest {
  readonly writeClass?: WriteClass | undefined;
  /** A part of the key, the endpoint or the thread. */
  readonly text?: string | undefined;
}

/** The guard that watches running campaigns of the agent names its actions like this. */
export const INCIDENT_PREFIX = 'guard-';

export interface IAgentActionRepository {
  find(idempotencyKey: string): Promise<IAgentActionRecord | null>;
  /**
   * Takes the key until the transaction ends, and for good when it commits; answers the id. `null` when another
   * request has it: one that runs at the same moment is waited for. A failed or forgotten action goes on.
   */
  open(
    request: Pick<IAgentRequest, 'idempotencyKey' | 'endpoint' | 'requestHash'>,
    transaction: ITransaction,
  ): Promise<number | null>;
  close(id: number, answer: IAgentAnswer, audit: IAgentActionAudit, transaction: ITransaction): Promise<void>;
  /** What became of a pending action. */
  finish(id: number, status: 'applied' | 'failed'): Promise<void>;
  /** Nobody else reverts it until the transaction ends. */
  lock(idempotencyKey: string, transaction: ITransaction): Promise<IAgentActionRecord | null>;
  /** What the guard stopped since then: where a campaign of the agent went wrong. */
  listIncidentEndpoints(since: Date, transaction: ITransaction): Promise<string[]>;
  markReverted(id: number, byKey: string, transaction: ITransaction): Promise<void>;
  /** The latest first. */
  search(search: IAgentActionSearch): Promise<IPage<IAgentActionView>>;
}

export const AGENT_ACTION_REPOSITORY = Symbol('AGENT_ACTION_REPOSITORY');
