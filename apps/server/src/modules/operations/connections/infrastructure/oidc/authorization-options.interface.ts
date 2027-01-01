import type { Audience } from '../../domain/connection-scope.js';

export interface IAuthorizationOptions {
  /**
   * The addresses of the admin site and of the shop, which can be the same one. Sign-in, consent and endpoint of an
   * audience are all at its own, so the browser never changes the host.
   */
  readonly sites: Readonly<Record<Audience, string>>;
  /** Signs the cookies of a sign-in; `null`: nobody can turn connections on. */
  readonly key: string | null;
}

export const AUTHORIZATION_OPTIONS = Symbol('AUTHORIZATION_OPTIONS');
