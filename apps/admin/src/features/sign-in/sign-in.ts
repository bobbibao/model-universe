import { ApiProblem } from '../../lib/api-problem';
import { shopApi } from '../../lib/shop-api';

export interface ICredentials {
  readonly email: string;
  readonly password: string;
}

export interface ISetupStep {
  readonly name: 'setup';
  readonly secret: string;
  readonly uri: string;
}

/** What the person does next. The server asks for a second factor of everybody, so a first sign-in adds an app. */
export type SignInStep =
  | { readonly name: 'password' }
  | { readonly name: 'code' }
  | ISetupStep
  | { readonly name: 'recovery'; readonly codes: readonly string[] }
  | { readonly name: 'done' };

const beginSetup = async (credentials: ICredentials): Promise<SignInStep> => {
  const { data, error, response } = await shopApi.POST('/api/v1/admin/auth/second-factor/setup', {
    body: { ...credentials },
  });
  if (data) return { name: 'setup', ...data };
  throw new ApiProblem(response, error);
};

export const signIn = async (credentials: ICredentials, code?: string): Promise<SignInStep> => {
  const { data, error, response } = await shopApi.POST('/api/v1/admin/auth/login', {
    body: { ...credentials, ...(code && { code }) },
  });
  if (data) return { name: 'done' };
  const problem = new ApiProblem(response, error);
  if (problem.reason === 'SECOND_FACTOR_REQUIRED') return { name: 'code' };
  if (problem.reason === 'SECOND_FACTOR_SETUP_REQUIRED') return beginSetup(credentials);
  throw problem;
};

/** Signs in too; the recovery codes are shown this once. */
export const confirmSetup = async (credentials: ICredentials, code: string): Promise<SignInStep> => {
  const { data, error, response } = await shopApi.POST('/api/v1/admin/auth/second-factor/confirm', {
    body: { ...credentials, code },
  });
  if (data) return { name: 'recovery', codes: data.recoveryCodes };
  throw new ApiProblem(response, error);
};
