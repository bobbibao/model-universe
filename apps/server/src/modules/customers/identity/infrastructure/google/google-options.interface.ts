export interface IGoogleEndpoints {
  readonly signIn: string;
  readonly token: string;
  readonly keys: string;
}

export interface IGoogleOptions {
  /** `null` turns signing in with Google off. */
  readonly credentials: { readonly clientId: string; readonly clientSecret: string } | null;
  /** Registered at Google, which refuses any other. */
  readonly callbackUrl: string;
  /** Another server, for tests. */
  readonly endpoints?: IGoogleEndpoints;
}

export const GOOGLE_OPTIONS = Symbol('GOOGLE_OPTIONS');
