export interface IPasswordHasher {
  hash(password: string): Promise<string>;
  /** Takes as long without a hash, so that the time of an answer does not tell whether an account exists. */
  verify(password: string, hash: string | undefined): Promise<boolean>;
}

export const PASSWORD_HASHER = Symbol('PASSWORD_HASHER');
