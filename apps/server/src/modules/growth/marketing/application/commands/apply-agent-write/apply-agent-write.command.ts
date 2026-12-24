import { Command } from '@nestjs/cqrs';
import type { IWriteRefusal, WriteApproval } from '../../../domain/agent-write.policy.js';
import type { AgentUndo, AgentWrite } from '../../../domain/agent-write.js';
import type { GrowthCapability } from '../../../domain/capability.js';

export interface IAppliedWrite {
  /** One line for the record of the agent. */
  readonly detail: string;
  /** `null` for what needs no way back, such as a pause. */
  readonly undo: AgentUndo | null;
}

export type AgentWriteResult =
  | ({
      readonly isApplied: true;
      readonly approval: WriteApproval;
      readonly capabilities: readonly GrowthCapability[];
    } & IAppliedWrite)
  | { readonly isApplied: false; readonly refusal: IWriteRefusal };

/** The agent changes marketing. Refused writes change nothing. */
export class ApplyAgentWriteCommand extends Command<AgentWriteResult> {
  constructor(
    readonly write: AgentWrite,
    /** A person approved exactly this request; the gateway checked the grant. */
    readonly isGranted: boolean,
    /** The recorded action this write belongs to. */
    readonly agentActionId: number,
  ) {
    super();
  }
}
