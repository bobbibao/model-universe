import { Command } from '@nestjs/cqrs';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IWriteRefusal, WriteApproval } from '../../../../domain/agent/agent-write.policy.js';
import type { AgentUndo, AgentWrite } from '../../../../domain/agent/agent-write.js';
import type { GrowthCapability } from '../../../../domain/shared/capability.js';

export interface IAppliedWrite {
  /** One line for the record of the agent. */
  readonly detail: string;
  /** `null` for what needs no way back, such as a pause. */
  readonly undo: AgentUndo | null;
}

export interface IRecordedWrite extends IAppliedWrite {
  readonly approval: WriteApproval;
  readonly capabilities: readonly GrowthCapability[];
}

/** The record the gateway keeps of a write; both commit or roll back with it. */
export interface IAgentWriteRecord {
  /** Before anything else, so that the same request never runs twice. Answers the id of the recorded action. */
  open(transaction: ITransaction): Promise<number>;
  close(agentActionId: number, written: IRecordedWrite, transaction: ITransaction): Promise<void>;
}

export type AgentWriteResult =
  ({ readonly isApplied: true } & IRecordedWrite) | { readonly isApplied: false; readonly refusal: IWriteRefusal };

/**
 * The agent changes marketing. Refused writes change nothing. When a platform refuses, it throws after the record was
 * committed: the write is taken back here, and the gateway marks its record.
 */
export class ApplyAgentWriteCommand extends Command<AgentWriteResult> {
  constructor(
    readonly write: AgentWrite,
    /** A person approved exactly this request; the gateway checked the grant. */
    readonly isGranted: boolean,
    readonly record: IAgentWriteRecord,
  ) {
    super();
  }
}
