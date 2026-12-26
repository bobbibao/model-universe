import { Command } from '@nestjs/cqrs';
import type { IGoogleChallenge } from '../../../../domain/google-sign-in/google-sign-in.policy.js';

export interface IStartedGoogleSignIn {
  /** Google's page. */
  readonly url: string;
  /** For the browser to keep until it comes back. */
  readonly challenge: IGoogleChallenge;
}

/** Someone chooses "sign in with Google" in the shop. */
export class StartGoogleSignInCommand extends Command<IStartedGoogleSignIn> {}
