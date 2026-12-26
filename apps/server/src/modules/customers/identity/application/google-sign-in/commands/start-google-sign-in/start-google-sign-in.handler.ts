import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { createGoogleChallenge } from '../../../../domain/google-sign-in/google-sign-in.policy.js';
import {
  GOOGLE_IDENTITY_PROVIDER,
  type IGoogleIdentityProvider,
} from '../../ports/google-identity-provider.interface.js';
import { type IStartedGoogleSignIn, StartGoogleSignInCommand } from './start-google-sign-in.command.js';

@CommandHandler(StartGoogleSignInCommand)
export class StartGoogleSignInHandler implements ICommandHandler<StartGoogleSignInCommand> {
  constructor(@Inject(GOOGLE_IDENTITY_PROVIDER) private readonly google: IGoogleIdentityProvider) {}

  // `async` turns a refusal into a rejected promise.
  // eslint-disable-next-line @typescript-eslint/require-await
  async execute(): Promise<IStartedGoogleSignIn> {
    const challenge = createGoogleChallenge();
    return { url: this.google.signInUrl(challenge), challenge };
  }
}
