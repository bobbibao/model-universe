import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { InvalidRequestError, UnavailableError } from '#common/domain/errors.js';
import type {
  IGoogleIdentity,
  IGoogleIdentityProvider,
} from '../../application/google-sign-in/ports/google-identity-provider.interface.js';
import type { IGoogleChallenge } from '../../domain/google-sign-in/google-sign-in.policy.js';
import { GOOGLE_OPTIONS, type IGoogleEndpoints, type IGoogleOptions } from './google-options.interface.js';
import { identitySchema, tokenAnswerSchema } from './google.schema.js';

export const GOOGLE_ENDPOINTS: IGoogleEndpoints = {
  signIn: 'https://accounts.google.com/o/oauth2/v2/auth',
  token: 'https://oauth2.googleapis.com/token',
  keys: 'https://www.googleapis.com/oauth2/v3/certs',
};
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const TIMEOUT_MS = 10_000;

/** OpenID Connect with a code, PKCE and a nonce. Google's tokens are read once and never stored. */
@Injectable()
export class GoogleIdentityProvider implements IGoogleIdentityProvider {
  private readonly endpoints: IGoogleEndpoints;
  /** Google's public keys: fetched when needed and kept for ten minutes. */
  private readonly keys: ReturnType<typeof createRemoteJWKSet>;

  constructor(@Inject(GOOGLE_OPTIONS) private readonly options: IGoogleOptions) {
    this.endpoints = options.endpoints ?? GOOGLE_ENDPOINTS;
    this.keys = createRemoteJWKSet(new URL(this.endpoints.keys));
  }

  get isEnabled(): boolean {
    return this.options.credentials !== null;
  }

  signInUrl({ state, nonce, verifier }: IGoogleChallenge): string {
    const url = new URL(this.endpoints.signIn);
    url.search = new URLSearchParams({
      client_id: this.credentials().clientId,
      redirect_uri: this.options.callbackUrl,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      nonce,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
      prompt: 'select_account',
    }).toString();
    return url.href;
  }

  async identify(code: string, { nonce, verifier }: IGoogleChallenge): Promise<IGoogleIdentity> {
    const { clientId } = this.credentials();
    const idToken = await this.exchange(code, verifier);
    try {
      const { payload } = await jwtVerify(idToken, this.keys, {
        issuer: ISSUERS,
        audience: clientId,
        algorithms: ['RS256'],
        requiredClaims: ['sub', 'exp', 'iat', 'email', 'email_verified', 'nonce'],
      });
      if (payload.nonce !== nonce) throw new Error('The token belongs to another sign-in.');
      if (payload.azp !== undefined && payload.azp !== clientId) throw new Error('The token is for another client.');
      return identitySchema.parse(payload);
    } catch (error) {
      throw new InvalidRequestError('Google did not confirm who signed in.', {
        reason: 'GOOGLE_IDENTITY_INVALID',
        cause: error,
      });
    }
  }

  private async exchange(code: string, verifier: string): Promise<string> {
    const { clientId, clientSecret } = this.credentials();
    try {
      const response = await fetch(this.endpoints.token, {
        method: 'POST',
        signal: AbortSignal.timeout(TIMEOUT_MS),
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: this.options.callbackUrl,
          code,
          code_verifier: verifier,
          grant_type: 'authorization_code',
        }),
      });
      if (response.ok) return tokenAnswerSchema.parse(await response.json()).id_token;
    } catch (error) {
      throw new UnavailableError('Google does not answer.', { reason: 'GOOGLE_UNAVAILABLE', cause: error });
    }
    throw new InvalidRequestError('Google refused the code.', { reason: 'GOOGLE_CODE_REFUSED' });
  }

  private credentials() {
    if (!this.options.credentials) {
      throw new UnavailableError('Signing in with Google is not configured.', { reason: 'GOOGLE_NOT_CONFIGURED' });
    }
    return this.options.credentials;
  }
}
