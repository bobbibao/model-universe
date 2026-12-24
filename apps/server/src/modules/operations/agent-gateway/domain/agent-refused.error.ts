export type RefusalCode =
  'agent_disabled' | 'approval_required' | 'budget_exceeded' | 'conflict' | 'limit_exceeded' | 'not_found' | 'overlap';

/** The shop does not do what the agent asked; the codes and reasons are those of the contract of the Agent API. */
export class AgentRefusedError extends Error {
  constructor(
    readonly code: RefusalCode,
    message: string,
    /** The rule, such as `margin_floor`. */
    readonly reason?: string,
  ) {
    super(message);
    this.name = AgentRefusedError.name;
  }
}
