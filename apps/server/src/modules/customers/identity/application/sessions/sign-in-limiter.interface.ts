export interface ISignInAttempt {
  readonly email: string;
  readonly sourceIp: string;
}

/** Limits failed sign-ins per address and account, and per address over all accounts. */
export interface ISignInLimiter {
  /** Counts the attempt before the password is checked, so that parallel guesses count too; the seconds to wait when
   * there were too many. */
  take(attempt: ISignInAttempt): Promise<number | null>;
  /** The attempt was not a failure of the person: it no longer counts. */
  giveBack(attempt: ISignInAttempt): Promise<void>;
  /** The person signed in: the failures of this account are forgotten, those of the address are not. */
  clear(attempt: ISignInAttempt): Promise<void>;
}

export const SIGN_IN_LIMITER = Symbol('SIGN_IN_LIMITER');
