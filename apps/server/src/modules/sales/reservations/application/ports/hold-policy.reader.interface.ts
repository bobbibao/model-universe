import type { ITransaction } from '#common/application/unit-of-work.interface.js';

export interface IHoldPolicy {
  readonly version: number;
  readonly ruleVersion: string | null;
}

/** What holds read of the policies, which have no facade yet. */
export interface IHoldPolicyReader {
  /** The latest approved policy for holds; `null` when the owner approved none. */
  findLatest(transaction: ITransaction): Promise<IHoldPolicy | null>;
}

export const HOLD_POLICY_READER = Symbol('HOLD_POLICY_READER');
