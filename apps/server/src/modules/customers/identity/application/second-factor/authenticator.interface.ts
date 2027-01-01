/** The codes of an authenticator app (TOTP). */
export interface IAuthenticator {
  createSecret(): string;
  /** What the app reads from the QR code. */
  setupUri(email: string, secret: string): string;
  /** The half minute the code belongs to; `null` when it is wrong or not newer than `afterTimeStep`. */
  verify(secret: string, code: string, afterTimeStep: number): Promise<number | null>;
}

export const AUTHENTICATOR = Symbol('AUTHENTICATOR');
