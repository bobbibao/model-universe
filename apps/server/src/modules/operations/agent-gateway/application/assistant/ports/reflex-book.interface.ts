import type { TurnOutcome } from '../../../domain/assistant/turn-outcome.policy.js';

/** An answer the assistant gives without its models; the agent keeps it. */
export interface IReflex {
  readonly id: string;
  readonly locale: string;
  /** With slots such as `{order_status}`, which code fills with what is true now. */
  readonly template: string;
  /** Written by a person (`data/reflexes` of the agent), or else learned from the models. */
  readonly isTaught: boolean;
  /** Questions it stands for, without their numbers. */
  readonly examples: readonly string[];
  /** `shadow`: only compared with what the models answer. */
  readonly status: 'shadow' | 'on' | 'off';
  /** An admin switched it off, whatever its status. */
  readonly ownerOff: boolean;
  /** All four since the status last changed. */
  readonly hits: number;
  readonly unhelped: number;
  readonly matches: number;
  readonly misses: number;
}

/** The learned answers, in the `customer_reflexes` graph of the agent. */
export interface IReflexBook {
  list(): Promise<readonly IReflex[]>;
  /** `null` when there is no such answer. A learned one that is switched on again starts in the shadow. */
  switch(id: string, isOn: boolean): Promise<IReflex | null>;
  /** The nightly run: new ones, all in the shadow. */
  learn(): Promise<readonly IReflex[]>;
  tellOutcomes(outcomes: ReadonlyMap<string, TurnOutcome>): Promise<void>;
}

export const REFLEX_BOOK = Symbol('REFLEX_BOOK');
