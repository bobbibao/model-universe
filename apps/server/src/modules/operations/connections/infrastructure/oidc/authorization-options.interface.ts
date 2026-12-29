export interface IAuthorizationOptions {
  /** The address of the shop. Sign-in, consent and endpoint are all there, so the browser never changes the host. */
  readonly shopUrl: string;
  /** Signs the cookies of a sign-in; `null`: nobody can turn connections on. */
  readonly key: string | null;
}

export const AUTHORIZATION_OPTIONS = Symbol('AUTHORIZATION_OPTIONS');
