/** Limits wrong codes per account over all addresses: only someone who knows the password gets this far. */
export interface ISecondFactorLimiter {
  /** Counts the try before the code is checked; the seconds to wait when there were too many. */
  take(userId: number): Promise<number | null>;
  clear(userId: number): Promise<void>;
}

export const SECOND_FACTOR_LIMITER = Symbol('SECOND_FACTOR_LIMITER');
