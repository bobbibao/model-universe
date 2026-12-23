import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import {
  GOOGLE_IDENTITY_PROVIDER,
  type IGoogleIdentityProvider,
} from '../../ports/google-identity-provider.interface.js';
import { GetSignInProvidersQuery, type ISignInProviders } from './get-sign-in-providers.query.js';

@QueryHandler(GetSignInProvidersQuery)
export class GetSignInProvidersHandler implements IQueryHandler<GetSignInProvidersQuery> {
  constructor(@Inject(GOOGLE_IDENTITY_PROVIDER) private readonly google: IGoogleIdentityProvider) {}

  execute(): Promise<ISignInProviders> {
    return Promise.resolve({ google: this.google.isEnabled });
  }
}
