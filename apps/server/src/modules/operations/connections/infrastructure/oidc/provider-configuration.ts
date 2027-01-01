import { generateKeyPairSync } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { type Configuration, errors, type FindAccount } from 'oidc-provider';
import type { PublicWebReader } from '#platform/http/public-web.reader.js';
import { type Audience, CONNECTION_SCOPES, SCOPES_OF } from '../../domain/connection-scope.js';
import { MAX_DAYS, MAX_IDLE_DAYS } from '../../domain/connection.entity.js';
import {
  findApplication,
  isKeysAddress,
  mayReturnTo,
  provesItselfAsKnown,
} from '../../domain/known-application.policy.js';
import type { ConnectionChecker } from '../../application/services/connection.checker.js';
import type { OauthRecordRepository } from '../persistence/oauth-record.repository.js';
import { OauthRecordAdapter } from './oauth-record.adapter.js';
import { refusalPage } from './refusal-page.js';

const logger = new Logger('AuthorizationServer');

const MINUTE = 60;
const DAY = 24 * 60 * MINUTE;
/** The documents have a few hundred bytes, a public key as many. */
const DOCUMENT_BYTES = 5 * 1024;
const KEYS_BYTES = 64 * 1024;
/** An application signs a proof for the request it sends at once; one for longer is worth stealing. */
const MAX_PROOF_SECONDS = 10 * MINUTE;
/** Between the clock of an application and ours. */
const CLOCK_TOLERANCE_SECONDS = 10;

const PATHS = {
  authorization: '/api/oauth/authorize',
  token: '/api/oauth/token',
  revocation: '/api/oauth/revoke',
  jwks: '/api/oauth/jwks',
} as const;

/** The library wants a session of its own in the browser; `AuthorizationServer` lets none count. */
export const SESSION_COOKIE = 'mu_connect_session';

interface IParts {
  /** Whose sign-in it is; the first one when an application does not say. */
  readonly audiences: readonly Audience[];
  /** The endpoints a token can be for: one of them. */
  readonly resources: Readonly<Record<Audience, string>>;
  readonly audienceOf: (resource: unknown) => Audience | undefined;
  readonly consentUrls: Readonly<Record<Audience, string>>;
  readonly key: string;
  readonly records: OauthRecordRepository;
  readonly checker: ConnectionChecker;
  readonly web: PublicWebReader;
}

/** The library wants a key for ID tokens, which this server never gives, so it is a new one in each process. */
const unusedSigningKey = () =>
  generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ format: 'jwk' }) as object;

const readDocument = async (web: PublicWebReader, address: string): Promise<Response> => {
  const maxBytes = isKeysAddress(address) ? KEYS_BYTES : DOCUMENT_BYTES;
  const limits = { maxBytes, timeoutMs: 5000, accept: 'application/json' };
  const { status, headers, content } = await web.read(address, limits).catch((error: unknown) => {
    // The person only reads that the shop does not know the application.
    logger.warn(`The document or the keys of an application could not be read: ${address}: ${String(error)}`);
    throw error;
  });
  return new Response(new Uint8Array(content), {
    status,
    headers: { 'cache-control': headers['cache-control'] ?? '' },
  });
};

/** OAuth 2.1 for the applications we know: codes with PKCE, short tokens, and no registration. */
export const providerConfiguration = ({
  audiences,
  resources,
  audienceOf,
  consentUrls,
  key,
  records,
  checker,
  web,
}: IParts): Configuration => {
  const isAtHttps = consentUrls.shop.startsWith('https:');
  // The browser keeps cookies with this prefix to one host; it takes them only over https.
  const prefix = isAtHttps ? '__Host-' : '';
  const cookie = { httpOnly: true, sameSite: 'lax', path: '/', secure: isAtHttps } as const;
  const findAccount: FindAccount = async (_, accountId, token) => {
    // At the moment of the consent the application has nothing yet.
    if (token && !(await checker.use(token.grantId ?? ''))) return undefined;
    return { accountId, claims: () => ({ sub: accountId }) };
  };
  const [usual = 'shop'] = audiences;
  return {
    adapter: (kind) => new OauthRecordAdapter(kind, records),
    jwks: { keys: [unusedSigningKey()] },
    routes: PATHS,
    cookies: {
      keys: [key],
      names: { session: SESSION_COOKIE, interaction: `${prefix}mu_connect`, resume: 'mu_connect_resume' },
      long: cookie,
      short: cookie,
    },
    responseTypes: ['code'],
    pkce: { required: () => true },
    clientAuthMethods: ['none', 'private_key_jwt'],
    enabledJWA: { clientAuthSigningAlgValues: ['RS256'] },
    clockTolerance: CLOCK_TOLERANCE_SECONDS,
    assertJwtClientAuthClaimsAndHeader: (_, { exp }) => {
      if (Number(exp) > Date.now() / 1000 + MAX_PROOF_SECONDS + CLOCK_TOLERANCE_SECONDS)
        throw new errors.InvalidClientAuth(`a client assertion is good for ${MAX_PROOF_SECONDS} seconds at most`);
    },
    scopes: ['offline_access'],
    discovery: { scopes_supported: [...CONNECTION_SCOPES, 'offline_access'] },
    ttl: {
      AccessToken: 15 * MINUTE,
      AuthorizationCode: MINUTE,
      RefreshToken: MAX_IDLE_DAYS * DAY,
      Grant: MAX_DAYS * DAY,
      // Long enough to find the phone with the authenticator app.
      Interaction: 15 * MINUTE,
      Session: 15 * MINUTE,
      IdToken: MINUTE,
    },
    findAccount,
    issueRefreshToken: () => true,
    rotateRefreshToken: true,
    expiresWithSession: () => false,
    // A token that comes back or comes twice ends the whole connection.
    revokeGrantPolicy: () => true,
    // Never the one of an earlier sign-in: a person answers for every new connection.
    loadExistingGrant: ({ oidc }) => {
      const grantId = oidc.result?.consent?.grantId;
      return grantId === undefined ? Promise.resolve(undefined) : oidc.provider.Grant.find(grantId);
    },
    interactions: { url: (_, { uid, params }) => `${consentUrls[audienceOf(params.resource) ?? usual]}/${uid}` },
    renderError: (ctx, { error }) => {
      ctx.type = 'html';
      ctx.body = refusalPage(error);
    },
    fetch: (address) => readDocument(web, address instanceof Request ? address.url : String(address)),
    features: {
      devInteractions: { enabled: false },
      userinfo: { enabled: false },
      rpInitiatedLogout: { enabled: false },
      revocation: { enabled: true },
      clientIdMetadataDocument: {
        enabled: true,
        ack: 'draft-03',
        allowFetch: (_, clientId) => findApplication(clientId) !== undefined,
        allowClient: (_, { clientId, redirectUris = [], clientAuthMethod: method, jwksUri: keysAddress }) => {
          const application = findApplication(clientId);
          if (!application) return false;
          const isAsKnown =
            redirectUris.every((address) => mayReturnTo(application, address)) &&
            provesItselfAsKnown(application, { method, keysAddress });
          if (!isAsKnown) logger.warn(`The document of ${application.name} says something else than we know.`);
          return isAsKnown;
        },
      },
      resourceIndicators: {
        enabled: true,
        defaultResource: () => resources[usual],
        useGrantedResource: () => true,
        getResourceServerInfo: async (_, asked) => {
          const audience = audienceOf(asked);
          if (!audience || !audiences.includes(audience) || !(await checker.isOn(audience)))
            throw new errors.InvalidTarget();
          return { scope: SCOPES_OF[audience].join(' '), audience: asked, accessTokenFormat: 'opaque' };
        },
      },
    },
  };
};
