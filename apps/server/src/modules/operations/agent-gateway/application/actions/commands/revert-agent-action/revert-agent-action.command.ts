import { Command } from '@nestjs/cqrs';
import type { IAgentAnswer, IAgentRequest } from '../../../../domain/actions/agent-request.js';

/** Takes an earlier action back. Protective: also after the owner switched the agent off, and without an approval. */
export class RevertAgentActionCommand extends Command<IAgentAnswer> {
  constructor(
    readonly request: IAgentRequest,
    /** The Idempotency-Key of the action. */
    readonly ofKey: string,
    /** The admin who takes it back on the admin site; without one it is the agent. */
    readonly adminId?: number,
  ) {
    super();
  }
}
