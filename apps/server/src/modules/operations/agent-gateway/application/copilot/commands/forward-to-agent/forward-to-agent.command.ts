import { Command } from '@nestjs/cqrs';
import type { AgentServerMethod } from '../../../../domain/copilot/agent-route.policy.js';
import type { IApprover } from '../../../approvals/approver.js';
import type { IAgentServerReply } from '../../ports/agent-server.interface.js';

export interface IAgentPageRequest {
  readonly method: AgentServerMethod;
  readonly path: string;
  readonly query: string;
  readonly body: unknown;
  readonly signal: AbortSignal;
}

/** What the admin site asks of the Agent Server. */
export class ForwardToAgentCommand extends Command<IAgentServerReply> {
  constructor(
    readonly approver: IApprover,
    readonly request: IAgentPageRequest,
    /** Without it a person only reads the proposals and the cases. */
    readonly canDecide: boolean,
  ) {
    super();
  }
}
