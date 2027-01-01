import { Command } from '@nestjs/cqrs';
import type { AgentOrder } from '../../agent-order.js';
import type { IAgentAnswer, IAgentRequest } from '../../../../domain/actions/agent-request.js';

/** The agent asks the shop for a change, or brings data. Applied once per Idempotency-Key. */
export class ApplyAgentRequestCommand extends Command<IAgentAnswer> {
  constructor(
    readonly request: IAgentRequest,
    readonly order: AgentOrder,
    /** The signed approval of a person, not checked yet. */
    readonly grantToken: string | null,
    /** Checks everything and changes nothing. */
    readonly isDryRun: boolean,
  ) {
    super();
  }
}
