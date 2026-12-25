import { z } from 'zod';
import { JsonHttpClient } from '../json-http.client.js';

export interface IGoogleAdsAccount {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly developerToken: string;
  readonly refreshToken: string;
  /** The ad account, digits only. */
  readonly customerId: string;
  /** The manager account, when the ad account belongs to one. */
  readonly loginCustomerId: string | undefined;
  /** Other servers, for tests. */
  readonly baseUrl?: string | undefined;
  readonly tokenUrl?: string | undefined;
}

const API_URL = 'https://googleads.googleapis.com/v25';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const MINUTE_MS = 60_000;
const RETRYABLE_STATUSES = new Set(['RESOURCE_EXHAUSTED', 'ABORTED', 'INTERNAL', 'UNAVAILABLE', 'DEADLINE_EXCEEDED']);

const tokenSchema = z.object({ access_token: z.string(), expires_in: z.number() });
const failureSchema = z.object({ error: z.object({ message: z.string(), status: z.string().optional() }) });

const explainGoogleError = (answer: unknown) => {
  const failure = failureSchema.safeParse(answer).data?.error;
  return { message: failure?.message, isTransient: RETRYABLE_STATUSES.has(failure?.status ?? '') };
};

/** Signs in with the refresh token when the token before it is about to end. */
const signIn = ({ clientId, clientSecret, refreshToken, tokenUrl = TOKEN_URL }: IGoogleAdsAccount) => {
  let token: { readonly value: string; readonly expiresAt: number } | undefined;
  const http = new JsonHttpClient({
    platform: 'Google Ads',
    baseUrl: tokenUrl,
    headers: () => Promise.resolve({}),
    explain: () => ({ message: 'signing in to the account failed.' }),
  });
  return async (): Promise<string> => {
    if (token && token.expiresAt > Date.now()) return token.value;
    const body = {
      ...{ grant_type: 'refresh_token', refresh_token: refreshToken },
      ...{ client_id: clientId, client_secret: clientSecret },
    };
    const granted = tokenSchema.parse(await http.send('', { method: 'POST', body }));
    token = { value: granted.access_token, expiresAt: Date.now() + granted.expires_in * 1000 - MINUTE_MS };
    return token.value;
  };
};

/** Every path is below the ad account. */
export const googleAdsClient = (account: IGoogleAdsAccount): JsonHttpClient => {
  const { developerToken, loginCustomerId, customerId, baseUrl = API_URL } = account;
  const accessToken = signIn(account);
  return new JsonHttpClient({
    platform: 'Google Ads',
    baseUrl: `${baseUrl}/customers/${customerId}`,
    headers: async () => ({
      Authorization: `Bearer ${await accessToken()}`,
      'developer-token': developerToken,
      ...(loginCustomerId !== undefined && { 'login-customer-id': loginCustomerId }),
    }),
    explain: explainGoogleError,
  });
};
