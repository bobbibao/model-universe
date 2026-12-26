import { createHash } from 'node:crypto';
import { generateKeyPair } from 'jose';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { createGoogleChallenge } from '#modules/customers/identity/domain/google-sign-in/google-sign-in.policy.js';
import { GoogleIdentityProvider } from '#modules/customers/identity/infrastructure/google/google-identity.provider.js';
import { type Claims, startFakeGoogle } from '#test/fakes/fake-google.js';

let google: Awaited<ReturnType<typeof startFakeGoogle>>;
let provider: GoogleIdentityProvider;
beforeAll(async () => {
  google = await startFakeGoogle();
  provider = new GoogleIdentityProvider(google.options);
});
afterAll(() => google.stop());
afterEach(() => {
  vi.restoreAllMocks();
});

const identify = async (claims?: Claims, key?: Parameters<typeof google.choose>[2]) => {
  const challenge = createGoogleChallenge();
  const { code } = await google.choose(provider.signInUrl(challenge), claims, key);
  return provider.identify(code, challenge);
};
const now = () => Math.floor(Date.now() / 1000);

it('sends the person to Google with the challenge, but not with its verifier', () => {
  const challenge = createGoogleChallenge();
  const url = new URL(provider.signInUrl(challenge));
  expect(Object.fromEntries(url.searchParams)).toEqual({
    client_id: google.credentials.clientId,
    redirect_uri: 'https://shop.example/api/auth/google/callback',
    response_type: 'code',
    scope: 'openid email profile',
    state: challenge.state,
    nonce: challenge.nonce,
    code_challenge: createHash('sha256').update(challenge.verifier).digest('base64url'),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });
});

it('reads the identity from a token Google signed', async () => {
  const claims = {
    sub: 'person',
    email: ' Khach@Company.example ',
    hd: 'company.example',
    given_name: 'x'.repeat(300),
  };
  await expect(identify(claims)).resolves.toEqual({
    subject: 'person',
    email: 'khach@company.example',
    workspaceDomain: 'company.example',
    firstName: 'x'.repeat(255),
    lastName: null,
  });
  await expect(identify({ iss: 'accounts.google.com', azp: undefined })).resolves.toMatchObject({
    workspaceDomain: null,
  });
});

it.each<[string, () => Claims]>([
  ['the nonce of another sign-in', () => ({ nonce: 'other' })],
  ['no nonce', () => ({ nonce: undefined })],
  ['another audience', () => ({ aud: 'other' })],
  ['another issuer', () => ({ iss: 'https://evil.example' })],
  ['another authorized party', () => ({ azp: 'other' })],
  ['an email address Google did not check', () => ({ email_verified: false })],
  ['the text "true" for a checked address', () => ({ email_verified: 'true' })],
  ['no email address', () => ({ email: undefined })],
  ['a wrong email address', () => ({ email: 'not-an-email' })],
  ['no subject', () => ({ sub: undefined })],
  ['no expiry', () => ({ exp: undefined })],
  ['an expired token', () => ({ iat: now() - 600, exp: now() - 300 })],
])('refuses %s', async (_, claims) => {
  await expect(identify(claims())).rejects.toMatchObject({ reason: 'GOOGLE_IDENTITY_INVALID' });
});

it('refuses a token somebody else signed', async () => {
  const { privateKey } = await generateKeyPair('RS256');
  await expect(identify({}, privateKey)).rejects.toMatchObject({ reason: 'GOOGLE_IDENTITY_INVALID' });
});

it('gets nothing for a used code or with another verifier', async () => {
  const challenge = createGoogleChallenge();
  const { code } = await google.choose(provider.signInUrl(challenge));
  await provider.identify(code, challenge);
  await expect(provider.identify(code, challenge)).rejects.toMatchObject({ reason: 'GOOGLE_CODE_REFUSED' });

  const { code: stolen } = await google.choose(provider.signInUrl(challenge));
  const thief = { ...challenge, verifier: createGoogleChallenge().verifier };
  await expect(provider.identify(stolen, thief)).rejects.toMatchObject({ reason: 'GOOGLE_CODE_REFUSED' });
});

it('gives up on a Google that does not answer in ten seconds', async () => {
  const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort());
  await expect(identify()).rejects.toMatchObject({ code: 'unavailable', reason: 'GOOGLE_UNAVAILABLE' });
  expect(timeout).toHaveBeenCalledExactlyOnceWith(10_000);
});

it('without credentials is switched off', async () => {
  const off = new GoogleIdentityProvider({ ...google.options, credentials: null });
  expect(off.isEnabled).toBe(false);
  expect(() => off.signInUrl(createGoogleChallenge())).toThrow('not configured');
  await expect(off.identify('code', createGoogleChallenge())).rejects.toMatchObject({
    reason: 'GOOGLE_NOT_CONFIGURED',
  });
});
