import type { AgentServerMethod } from '../../domain/agent-route.policy.js';

export interface IAgentServerCall {
  /** The admin who asks; the Agent Server knows them by their id. */
  readonly userId: number;
  readonly method: AgentServerMethod;
  readonly path: string;
  /** As in the address, without the question mark. */
  readonly query?: string;
  readonly body?: object;
  /** Of the browser: it went away. */
  readonly signal?: AbortSignal;
}

export interface IAgentServerReply {
  readonly status: number;
  /** JSON, or the events of a run as they happen. */
  readonly content: { readonly json: unknown } | { readonly events: ReadableStream<Uint8Array> };
}

/** The service the shop agent runs in. Its own answers, failures included, are passed on. */
export interface IAgentServer {
  send(call: IAgentServerCall): Promise<IAgentServerReply>;
}

export const AGENT_SERVER = Symbol('AGENT_SERVER');
