import type { ITransaction } from '#common/application/unit-of-work.interface.js';

export type VerificationPurpose = 'REGISTER' | 'RESET_PASSWORD';

export interface INewEmailVerification {
  readonly email: string;
  readonly purpose: VerificationPurpose;
  /** Of the code or the link; neither is stored itself. */
  readonly secretHash: string;
  readonly expiresAt: Date;
}

export interface IEmailVerification extends INewEmailVerification {
  readonly id: number;
  readonly sentAt: Date;
}

/** Proofs that somebody reads an email address: a sign-up code or a password reset link. */
export interface IEmailVerificationRepository {
  find(email: string, purpose: VerificationPurpose): Promise<IEmailVerification | null>;
  /** Requests for the same address wait for each other until the transaction ends, also when there is no proof yet. */
  lock(email: string, purpose: VerificationPurpose, transaction: ITransaction): Promise<IEmailVerification | null>;
  /** Replaces the earlier proof of this address and purpose; the id of the new one. */
  replace(verification: INewEmailVerification, transaction: ITransaction): Promise<number>;
  remove(id: number, transaction?: ITransaction): Promise<void>;
  /** Counts a try before the code is compared, so that parallel guesses count too; `false` when none is left. */
  takeAttempt(id: number, maxAttempts: number): Promise<boolean>;
  /** The code was right: gives the try back and allows a sign-up with this token. */
  allowSignUp(id: number, tokenHash: string, expiresAt: Date): Promise<void>;
  /** The email address whose code was right, while the token is valid. */
  lockBySignUpToken(tokenHash: string, transaction: ITransaction): Promise<IEmailVerification | null>;
  lockByResetToken(tokenHash: string, transaction: ITransaction): Promise<IEmailVerification | null>;
}

export const EMAIL_VERIFICATION_REPOSITORY = Symbol('EMAIL_VERIFICATION_REPOSITORY');
