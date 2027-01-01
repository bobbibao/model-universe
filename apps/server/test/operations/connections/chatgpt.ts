import { createSign, generateKeyPairSync, type KeyObject, randomUUID } from 'node:crypto';

export const CHATGPT_KEYS_ADDRESS = 'https://chatgpt.com/oauth/jwks.json';
const CLIENT_ID = 'https://chatgpt.com/oauth/client.json';
const RETURN_ADDRESS = 'https://chatgpt.com/connector_platform_oauth_redirect';

/** Word for word what the site of ChatGPT said on 2026-12-29. */
export const CHATGPT_DOCUMENT = {
  client_id: CLIENT_ID,
  redirect_uris: [RETURN_ADDRESS],
  client_name: 'ChatGPT',
  token_endpoint_auth_method: 'private_key_jwt',
  token_endpoint_auth_methods_supported: ['none', 'private_key_jwt'],
  grant_types: ['authorization_code', 'refresh_token', 'urn:ietf:params:oauth:grant-type:jwt-bearer'],
  response_types: ['code'],
  token_endpoint_auth_signing_alg: 'RS256',
  jwks_uri: CHATGPT_KEYS_ADDRESS,
};

/** Of this test run, in place of the keys of ChatGPT. */
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
export const CHATGPT_KEYS = {
  keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'of-the-test', use: 'sig', alg: 'RS256' }],
};

const encode = (part: object): string => Buffer.from(JSON.stringify(part)).toString('base64url');

/** What ChatGPT signs for each request, in seconds from now, or with something wrong in it. */
export const signedProof = ({
  claims = {},
  goodFor = 60,
  key = privateKey,
  algorithm = 'RS256',
}: {
  readonly claims?: object;
  readonly goodFor?: number;
  readonly key?: KeyObject;
  readonly algorithm?: string;
} = {}): Record<string, string> => {
  const now = Math.floor(Date.now() / 1000);
  const content = [
    encode({ alg: algorithm, kid: 'of-the-test', typ: 'JWT' }),
    encode({
      ...{ iss: CLIENT_ID, sub: CLIENT_ID, aud: 'https://shop.example/api/oauth/token', jti: randomUUID() },
      ...{ iat: now, exp: now + goodFor, ...claims },
    }),
  ].join('.');
  const signature = createSign(algorithm === 'RS384' ? 'RSA-SHA384' : 'RSA-SHA256').update(content);
  return {
    client_assertion_type: 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer',
    client_assertion: `${content}.${signature.sign(key, 'base64url')}`,
  };
};

export const CHATGPT = { clientId: CLIENT_ID, returnAddress: RETURN_ADDRESS, proof: () => signedProof() };
