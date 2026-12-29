import { generateKeyPairSync } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { OauthRecordAdapter } from '#modules/operations/connections/infrastructure/oidc/oauth-record.adapter.js';
import { OauthRecordRepository } from '#modules/operations/connections/infrastructure/persistence/oauth-record.repository.js';
import { CHATGPT, signedProof } from '../chatgpt.js';
import { type ConnectionsTestbed, createConnectionsTestbed, SHOP } from '../connections-testbed.js';

let bed: ConnectionsTestbed;
beforeAll(async () => {
  bed = await createConnectionsTestbed();
});
afterAll(() => bed.app.close());

const askForCode = async () => {
  const browser = bed.openBrowser();
  const { requestId, verifier } = await browser.ask(CHATGPT);
  const back = await browser.goBack(await browser.allow(requestId));
  return { code: back.searchParams.get('code')!, verifier };
};
/** A code of its own for each try, so that only the proof can be what is wrong. */
const tryWith = async (proof: (() => Record<string, string>) | undefined) => {
  const { code, verifier } = await askForCode();
  return bed.exchange(code, verifier, { ...CHATGPT, ...(proof ? { proof } : { proof: () => ({}) }) });
};

it('connects ChatGPT, which signs each request for a token', async () => {
  const { access_token: token, refresh_token: refreshToken, back } = await bed.connect({ application: CHATGPT });
  expect(`${back.origin}${back.pathname}`).toBe(CHATGPT.returnAddress);
  const { text } = await bed.callTool(token).expect(200);
  expect(text).toContain('ChatGPT');
  const next = await bed.refresh(refreshToken, CHATGPT);
  expect(next.status).toBe(200);
  expect(await bed.statusWith(next.access_token)).toBe(200);
  // A stolen refresh token is worth nothing without the key.
  expect(await bed.refresh(next.refresh_token, { ...CHATGPT, proof: () => ({}) })).toMatchObject({
    ...{ status: 401, error: 'invalid_client' },
  });
});

it.each([
  ['our address of tokens', `${SHOP}/api/oauth/token`],
  ['the name of our sign-in', SHOP],
])('takes a proof for %s', async (_, aud) => {
  expect((await tryWith(() => signedProof({ claims: { aud } }))).status).toBe(200);
});

describe('refuses', () => {
  const stranger = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
  it.each([
    ['no proof at all', () => ({})],
    ['a proof with another key', () => signedProof({ key: stranger })],
    ['one for somebody else', () => signedProof({ claims: { aud: 'https://other.example/api/oauth/token' } })],
    ['one that is over', () => signedProof({ goodFor: -60 })],
    ['one that is good for an hour', () => signedProof({ goodFor: 3600 })],
    ['one without an end', () => signedProof({ claims: { exp: undefined } })],
    ['one without a number of its own', () => signedProof({ claims: { jti: undefined } })],
    ['one of another application', () => signedProof({ claims: { iss: 'https://claude.ai/' } })],
    ['another algorithm', () => signedProof({ algorithm: 'RS384' })],
  ])('%s', async (_, proof) => {
    expect(await tryWith(proof)).toMatchObject({ status: 401, error: 'invalid_client' });
  });

  it('and writes down why, without the proof', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn');
    const proof = signedProof({ goodFor: 3600 });
    await tryWith(() => proof);
    const written = warn.mock.calls.flat().join('\n');
    warn.mockRestore();
    expect(written).toContain('An application did not prove who it is: a client assertion is good for 600 seconds');
    for (const part of proof.client_assertion!.split('.').slice(1)) expect(written).not.toContain(part);
  });

  it('a proof that comes twice', async () => {
    const proof = signedProof();
    expect((await tryWith(() => proof)).status).toBe(200);
    expect(await tryWith(() => proof)).toMatchObject({ status: 401, error: 'invalid_client' });
  });

  it('it also when both come before the first one is saved', async () => {
    const proofs = new OauthRecordAdapter('ReplayDetection', bed.app.get(OauthRecordRepository, { strict: false }));
    const save = () => proofs.upsert('one proof', { iss: CHATGPT.clientId }, 60);
    const answers = await Promise.allSettled([save(), save(), save()]);
    expect(answers.map(({ status }) => status).toSorted()).toEqual(['fulfilled', 'rejected', 'rejected']);
  });
});

it('says what ChatGPT looks for before it takes this document of its own', async () => {
  const { body } = await bed.http().get('/.well-known/oauth-authorization-server').expect(200);
  expect(body).toMatchObject({
    token_endpoint_auth_methods_supported: ['none', 'private_key_jwt'],
    token_endpoint_auth_signing_alg_values_supported: ['RS256'],
    ...{ client_id_metadata_document_supported: true, authorization_response_iss_parameter_supported: true },
  });
  const { back } = await bed.connect({ application: CHATGPT });
  expect(back.searchParams.get('iss')).toBe(SHOP);
  const browser = bed.openBrowser();
  const { requestId } = await browser.ask(CHATGPT);
  const refused = await browser.goBack(
    await browser.send('post', `/api/v1/admin/connections/requests/${requestId}/refuse`),
  );
  expect(refused.searchParams.get('error')).toBe('access_denied');
  expect(refused.searchParams.get('iss')).toBe(SHOP);
});
