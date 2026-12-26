import type { INewCustomerFact } from '../../../domain/assistant/customer-fact.js';

export interface ILearnRequest {
  /** The oldest first. */
  readonly messages: readonly { readonly role: 'user' | 'assistant'; readonly text: string }[];
  readonly known: readonly INewCustomerFact[];
  /** The settings, in the names of the agent. */
  readonly memory: object;
}

/** A small model that notes what customers say about themselves. It refuses what is sensitive or was not said. */
export interface IMemoryLearner {
  /** All that is known now: `known` without what the customer took back, and what is new. */
  learn(request: ILearnRequest): Promise<{ readonly facts: readonly INewCustomerFact[]; readonly costVnd: number }>;
}

export const MEMORY_LEARNER = Symbol('MEMORY_LEARNER');
