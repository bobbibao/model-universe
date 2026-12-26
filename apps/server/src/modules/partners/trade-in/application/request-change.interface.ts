import type { ITransaction } from '#common/application/unit-of-work.interface.js';

/** Who changes a buyback request or pawn contract, and which version of it they saw. */
export interface IRequestChange {
  readonly requestId: number;
  readonly expectedVersion: number;
  readonly actorUserId: number;
  /** Set for a customer, who only reaches their own requests. */
  readonly ownerUserId?: number | undefined;
}

/** What the history says about a step. */
export interface IStepNote {
  readonly action: string;
  readonly details: Readonly<Record<string, unknown>>;
}

/** Finds a request or contract for a change, and records what was done with it. */
export interface IRequestChanger<TRequest> {
  /** One step in one transaction: owner, version, change, history. */
  change(
    change: IRequestChange,
    work: (request: TRequest, transaction: ITransaction) => Promise<IStepNote>,
  ): Promise<void>;
  /** Someone else's request looks as if it did not exist, before anything about its state is said. */
  lock(target: Pick<IRequestChange, 'requestId' | 'ownerUserId'>, transaction: ITransaction): Promise<TRequest>;
  record(request: TRequest, actorUserId: number | null, note: IStepNote, transaction: ITransaction): Promise<void>;
}
