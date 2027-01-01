import type { AgentServerMethod } from '../../../domain/approvals/agent-route.policy.js';

/**
 * Who asks. Every admin acts as the owner; a customer may only run the customer graph and see their own threads;
 * `system` is the shop itself, in its worker.
 */
export interface IAgentActor {
  readonly role: 'owner' | 'customer' | 'system';
  /** How the Agent Server knows them: the id of an admin, a `CustomerSubject`, or the name of a job. */
  readonly subject: string;
}

export interface IAgentServerCall {
  readonly actor: IAgentActor;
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
