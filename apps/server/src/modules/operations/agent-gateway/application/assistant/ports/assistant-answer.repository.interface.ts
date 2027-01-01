import type { TurnOutcome } from '../../../domain/assistant/turn-outcome.policy.js';

/** `shared`: given before to another guest. `failed`: there was no answer. The others are the tiers of the agent. */
export const ANSWER_TIERS = ['shared', 'reflex', 'code', 'decision', 'fast', 'large', 'failed'] as const;
export type AnswerTier = (typeof ANSWER_TIERS)[number];

/** What the server did about numbers the agent had not read: it was `corrected`, or its sentences were left out. */
export type NumberCheck = 'corrected' | 'shortened';

export interface INewAssistantAnswer {
  readonly visitorKey: string;
  readonly tier: AnswerTier;
  /** The customer asked for a person. */
  readonly isHandoff: boolean;
  readonly firstWordMs: number;
  readonly totalMs: number;
  readonly costVnd: number;
  /** `null`: every number was right at once. */
  readonly numberCheck: NumberCheck | null;
  /** Of the agent, when it wants to know what becomes of the answer. */
  readonly turnId: string | null;
}

/** In milliseconds. */
export interface ISpeed {
  readonly median: number;
  readonly p95: number;
}

export interface IAssistantNumbers {
  readonly tiers: readonly { readonly tier: AnswerTier; readonly count: number }[];
  readonly handoffCount: number;
  readonly correctedCount: number;
  readonly shortenedCount: number;
  /** Of the answers, without those that failed; `null` when there is none. */
  readonly firstWordMs: ISpeed | null;
  readonly totalMs: ISpeed | null;
}

export interface IAssistantAnswerRepository {
  add(answer: INewAssistantAnswer): Promise<void>;
  /** On the latest answer of this visitor, when it is newer than `since` and has none yet. */
  setLastOutcome(visitorKey: string, outcome: TurnOutcome, since: Date): Promise<void>;
  /** Those the agent has not heard of, by turn. */
  listUntoldOutcomes(limit: number): Promise<ReadonlyMap<string, TurnOutcome>>;
  markTold(turnIds: readonly string[]): Promise<void>;
  countSince(since: Date): Promise<IAssistantNumbers>;
  removeBefore(moment: Date): Promise<void>;
}

export const ASSISTANT_ANSWER_REPOSITORY = Symbol('ASSISTANT_ANSWER_REPOSITORY');
