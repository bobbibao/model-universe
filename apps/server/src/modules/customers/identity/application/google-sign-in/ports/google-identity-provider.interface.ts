import type { IGoogleChallenge } from '../../../domain/google-sign-in/google-sign-in.policy.js';

export interface IGoogleIdentity {
  /** Google's id of the person; an email address can change. */
  readonly subject: string;
  /** Lower-case, and confirmed by Google. */
  readonly email: string;
  readonly workspaceDomain: string | null;
  readonly firstName: string | null;
  readonly lastName: string | null;
}

export interface IGoogleIdentityProvider {
  readonly isEnabled: boolean;
  /** The page where the person chooses a Google account. */
  signInUrl(challenge: IGoogleChallenge): string;
  /** Who chose; throws unless Google confirms it for this challenge. A code works once. */
  identify(code: string, challenge: IGoogleChallenge): Promise<IGoogleIdentity>;
}

export const GOOGLE_IDENTITY_PROVIDER = Symbol('GOOGLE_IDENTITY_PROVIDER');
