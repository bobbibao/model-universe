import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { text } from 'node:stream/consumers';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import type { IGoogleOptions } from '#modules/customers/identity/infrastructure/google/google-options.interface.js';

const KEY_ID = 'fake-google-key';

type SigningKey = Awaited<ReturnType<typeof generateKeyPair>>['privateKey'];
export type Claims = Readonly<Record<string, unknown>>;
interface IIssuedCode {
  readonly challenge: string;
  readonly redirectUri: string;
  readonly idToken: string;
}

/** Google as the shop sees it: a server with a token and a key endpoint, and `choose()` for the person at its page. */
export const startFakeGoogle = async () => {
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(publicKey)), kid: KEY_ID, alg: 'RS256', use: 'sig' };
  const credentials = { clientId: `client-${randomUUID()}`, clientSecret: randomBytes(16).toString('hex') };
  const codes = new Map<string, IIssuedCode>();
  const tokenRequests: URLSearchParams[] = [];

  /** Every code works once, with the secret of the client and the verifier of its challenge. */
  const redeem = (form: URLSearchParams): string | null => {
    const code = form.get('code') ?? '';
    const issued = codes.get(code);
    codes.delete(code);
    const isRight =
      issued?.challenge ===
        createHash('sha256')
          .update(form.get('code_verifier') ?? '')
          .digest('base64url') &&
      issued.redirectUri === form.get('redirect_uri') &&
      form.get('client_id') === credentials.clientId &&
      form.get('client_secret') === credentials.clientSecret &&
      form.get('grant_type') === 'authorization_code';
    return isRight ? issued.idToken : null;
  };
  const answer = async (request: IncomingMessage): Promise<{ status: number; body: object }> => {
    if (request.url === '/keys') return { status: 200, body: { keys: [jwk] } };
    const form = new URLSearchParams(await text(request));
    tokenRequests.push(form);
    const idToken = redeem(form);
    return idToken ? { status: 200, body: { id_token: idToken } } : { status: 400, body: { error: 'invalid_grant' } };
  };
  const server = createServer((request, response) => {
    void answer(request).then(({ status, body }) => {
      response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const options: IGoogleOptions = {
    credentials,
    callbackUrl: 'https://shop.example/api/auth/google/callback',
    endpoints: { signIn: 'https://google.example/choose', token: `${origin}/token`, keys: `${origin}/keys` },
  };

  /** The person picks an account on the page `signInUrl` opens; claims replace what Google would say. */
  const choose = async (signInUrl: string, claims: Claims = {}, key: SigningKey = privateKey) => {
    const page = new URL(signInUrl).searchParams;
    const now = Math.floor(Date.now() / 1000);
    const idToken = await new SignJWT({
      iss: 'https://accounts.google.com',
      aud: credentials.clientId,
      azp: credentials.clientId,
      sub: randomUUID(),
      email: `${randomUUID()}@gmail.com`,
      email_verified: true,
      nonce: page.get('nonce'),
      iat: now,
      exp: now + 300,
      ...claims,
    })
      .setProtectedHeader({ alg: 'RS256', kid: KEY_ID })
      .sign(key);
    const code = randomUUID();
    codes.set(code, {
      challenge: page.get('code_challenge') ?? '',
      redirectUri: page.get('redirect_uri') ?? '',
      idToken,
    });
    return { code, state: page.get('state') ?? '' };
  };
  const stop = () => new Promise((resolve) => server.close(resolve));
  return { options, credentials, tokenRequests, choose, stop };
};
