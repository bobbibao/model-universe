import { Query } from '@nestjs/cqrs';

export interface ISignInProviders {
  readonly google: boolean;
}

/** The ways to sign in besides the password that are configured. */
export class GetSignInProvidersQuery extends Query<ISignInProviders> {}
