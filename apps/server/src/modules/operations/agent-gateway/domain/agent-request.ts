/** What the agent says about its request; recorded, never trusted. */
export interface IAgentContext {
  readonly threadId: string | null;
  readonly runId: string | null;
  readonly optionId: string | null;
  readonly actionId: string | null;
  readonly stepNo: number | null;
  readonly riskTier: string | null;
  readonly modelProfile: string | null;
  readonly promptVersion: string | null;
}

export interface IAgentRequest {
  /** The path the agent called, such as `marketing/ads/x/pause`. */
  readonly endpoint: string;
  readonly idempotencyKey: string;
  readonly requestHash: string;
  readonly context: IAgentContext;
  readonly traceId: string | null;
}

/** One line for the record of the agent. */
export interface IAgentAnswer {
  readonly ref: string;
  readonly detail: string;
}

export interface INotice {
  readonly subject: string;
  readonly message: string;
  readonly severity: 'info' | 'warning' | 'critical';
  /** The same one is kept once a day. */
  readonly dedupeKey: string | null;
}

/** The endpoint of the record of a revert. */
export const REVERT = 'revert';
