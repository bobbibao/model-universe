import { randomBytes } from 'node:crypto';

/** Secrets of one sign-in that only the browser that started it holds. */
export interface IGoogleChallenge {
  /** Comes back in the address: the answer belongs to this browser. */
  readonly state: string;
  /** Comes back inside the signed identity: Google made it for this sign-in. */
  readonly nonce: string;
  /** Google gives the identity only to whoever knows it (PKCE). */
  readonly verifier: string;
}

const createSecret = (): string => randomBytes(32).toString('base64url');

export const createGoogleChallenge = (): IGoogleChallenge => ({
  state: createSecret(),
  nonce: createSecret(),
  verifier: createSecret(),
});

/** Google speaks for Gmail and Workspace addresses. Any other mailbox may have changed hands since Google checked it. */
export const isMailboxOfGoogle = (email: string, workspaceDomain: string | null): boolean =>
  email.endsWith('@gmail.com') || workspaceDomain !== null;

/** Browsers read `//` and `\` as the start of another site, and skip control characters before they look. */
const LEAVES_THE_SHOP = /^(?!\/)|^\/\/|[\\\p{Cc} ]/u;

/** Where to go after signing in: a path of the shop, or the fallback. */
export const safeRedirect = (path: string, fallback: string): string => (LEAVES_THE_SHOP.test(path) ? fallback : path);
