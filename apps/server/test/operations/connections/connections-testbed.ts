import { createHash, randomBytes } from 'node:crypto';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request, { type Response } from 'supertest';
import { OBJECT_STORAGE } from '#common/application/object-storage.interface.js';
import { type IPublicWebAnswer, type IPublicWebLimits, PublicWebReader } from '#platform/http/public-web.reader.js';
import { type Audience, SCOPES_OF } from '#modules/operations/connections/index.js';
import { InMemoryObjectStorage } from '#test/fakes/in-memory-object.storage.js';
import { insertRow } from '#test/support/insert-row.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { startApi } from '#test/support/test-apps.js';
import { CHATGPT, CHATGPT_DOCUMENT, CHATGPT_KEYS, CHATGPT_KEYS_ADDRESS } from './chatgpt.js';

export const SHOP = 'https://shop.example';
export const RESOURCE = `${SHOP}/api/mcp/admin`;
export const ACCOUNT_RESOURCE = `${SHOP}/api/mcp/account`;
const RESOURCES = { admin: RESOURCE, shop: ACCOUNT_RESOURCE } as const satisfies Record<Audience, string>;
/** What most tests ask for and allow. */
const USUAL = ['products:read', 'products:write', 'orders:read'];
const REQUESTS = { admin: '/api/v1/admin/connections/requests', shop: '/api/v1/connections/requests' } as const;

const documentOf = (clientId: string, name: string, redirectUris: string[], more: object = {}) => ({
  ...{ client_id: clientId, client_name: name, client_uri: 'https://claude.ai', redirect_uris: redirectUris },
  ...{ grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] },
  ...{ token_endpoint_auth_method: 'none', ...more },
});

export interface IApplication {
  readonly clientId: string;
  readonly returnAddress: string;
  /** What it sends along with each request for a token. */
  readonly proof?: () => Record<string, string>;
}

/** What the two applications of Claude say of themselves on their site. */
export const CLAUDE: IApplication = {
  clientId: 'https://claude.ai/oauth/mcp-oauth-client-metadata',
  returnAddress: 'https://claude.ai/api/mcp/auth_callback',
};
export const CLAUDE_CODE: IApplication = {
  clientId: 'https://claude.ai/oauth/claude-code-client-metadata',
  // Any free port: the document names none.
  returnAddress: 'http://localhost:3118/callback',
};
const DOCUMENTS = [
  documentOf(CLAUDE.clientId, 'Claude', [CLAUDE.returnAddress]),
  documentOf(CLAUDE_CODE.clientId, 'Claude Code', ['http://localhost/callback', 'http://127.0.0.1/callback'], {
    application_type: 'native',
  }),
  CHATGPT_DOCUMENT,
];

/** The sites of the applications, and of pictures. */
class FakeWeb {
  readonly asked: string[] = [];
  /** By address; anything else is not there. */
  readonly pictures = new Map<string, Buffer>();
  /** What ChatGPT says instead of a part of its document. */
  changesOfChatgpt: object = {};

  read(address: string, { maxBytes }: Pick<IPublicWebLimits, 'maxBytes'>): Promise<IPublicWebAnswer> {
    this.asked.push(address);
    const picture = this.pictures.get(address);
    if (picture && picture.length > maxBytes) return Promise.reject(new RangeError(`More than ${maxBytes} bytes.`));
    if (picture) return Promise.resolve({ status: 200, headers: {}, content: picture });
    const found = DOCUMENTS.find(({ client_id: clientId }) => clientId === address);
    const changed = address === CHATGPT.clientId ? { ...found, ...this.changesOfChatgpt } : found;
    const document = address === CHATGPT_KEYS_ADDRESS ? CHATGPT_KEYS : changed;
    const content = Buffer.from(JSON.stringify(document ?? {}));
    return Promise.resolve({ status: document ? 200 : 404, headers: {}, content });
  }
}

interface ITokens {
  readonly access_token: string;
  readonly refresh_token: string;
  readonly expires_in: number;
  readonly scope: string;
  readonly error?: string;
}

/** Replaces more of the shop with fakes. */
export type Override = NonNullable<NonNullable<Parameters<typeof startApi>[0]>['override']>;

interface IConnectOptions {
  readonly application?: IApplication;
  readonly host?: string;
  readonly actor?: Record<string, string>;
  readonly audience?: Audience;
  /** Left out: what most tests allow. */
  readonly scopes?: readonly string[];
}

interface IConnectionsTestbedOptions {
  readonly isOn?: boolean;
  readonly key?: string;
  readonly override?: Override;
}

export const createConnectionsTestbed = async ({
  isOn = true,
  key = 'k'.repeat(43),
  override = (builder) => builder,
}: IConnectionsTestbedOptions = {}) => {
  Object.assign(process.env, { CONNECTIONS_KEY: key });
  const web = new FakeWeb();
  const storage = new InMemoryObjectStorage();
  const app = await startApi({
    override: (builder) =>
      override(builder)
        .overrideProvider(PublicWebReader)
        .useValue(web)
        .overrideProvider(OBJECT_STORAGE)
        .useValue(storage),
  });
  const sequelize = app.get(Sequelize);
  const http = () => request(app.getHttpServer());
  let sequence = 0;
  const address = () => `203.0.113.${sequence++ % 250}`;

  const addUser = (role: 'ADMIN' | 'STAFF' | 'USER' = 'ADMIN') =>
    insertRow(sequelize, 'identity."user"', {
      ...{ email: `a${sequence++}@example.com`, password_hash: '-', first_name: 'Người', last_name: 'Mới', role },
      ...{ created_at: new Date(), updated_at: new Date() },
    });
  const ownerId = await addUser();
  const owner = signedInAs({ userId: ownerId, role: 'ADMIN', isOwner: true, hasStepUp: true });

  /** Somebody at a browser, with its cookies, at one of the hosts of the shop. */
  const openBrowser = (host = 'shop.example', actor: Record<string, string> = owner, audience: Audience = 'admin') => {
    const cookies = new Map<string, string>();
    const send = async (method: 'get' | 'post', url: string, body?: object): Promise<Response> => {
      const { pathname, search } = new URL(url, SHOP);
      const path = pathname + search;
      const jar = [...cookies].map(([name, value]) => `${name}=${value}`).join('; ');
      const client = http();
      const answer = await client[method](path)
        .set({ ...actor, Host: host, Cookie: jar, 'X-Forwarded-For': address() })
        .send(body);
      for (const cookie of answer.get('Set-Cookie') ?? []) {
        const [name = '', value = ''] = cookie.split(';', 1)[0]!.split(/=(.*)/s);
        if (value) cookies.set(name, value);
        else cookies.delete(name);
      }
      return answer;
    };
    /** Goes to the sign-in like an application sends a person there. */
    const ask = async (application = CLAUDE_CODE, changes: Record<string, string | undefined> = {}) => {
      const verifier = randomBytes(32).toString('base64url');
      const asked = {
        ...{ client_id: application.clientId, redirect_uri: application.returnAddress, response_type: 'code' },
        ...{ scope: SCOPES_OF[audience].join(' '), state: 'of the application', resource: RESOURCES[audience] },
        code_challenge: createHash('sha256').update(verifier).digest('base64url'),
        ...{ code_challenge_method: 'S256', ...changes },
      };
      const given = Object.entries<string | undefined>(asked).filter((pair): pair is [string, string] => !!pair[1]);
      const query = new URLSearchParams(given);
      const answer = await send('get', `/api/oauth/authorize?${query.toString()}`);
      const location = answer.get('Location') ?? '';
      return { answer, location, verifier, application, requestId: location.split('/').at(-1)! };
    };
    const allow = (requestId: string, scopes: readonly string[] = audience === 'admin' ? USUAL : SCOPES_OF.shop) =>
      send('post', `${REQUESTS[audience]}/${requestId}/allow`, { scopes });
    /** Follows the answer of the consent page back to the application. */
    const goBack = async (answered: Response): Promise<URL> => {
      const { continueTo } = answered.body as { continueTo: string };
      return new URL((await send('get', continueTo)).get('Location')!);
    };
    return { cookies, send, ask, allow, goBack, look: (id: string) => send('get', `${REQUESTS[audience]}/${id}`) };
  };

  const token = async (body: Record<string, string>) => {
    const answer = await http().post('/api/oauth/token').set('X-Forwarded-For', address()).type('form').send(body);
    return { status: answer.status, ...(answer.body as ITokens) };
  };
  const exchange = (code: string, verifier: string, application = CLAUDE_CODE, changes: Record<string, string> = {}) =>
    token({
      ...{ grant_type: 'authorization_code', code, code_verifier: verifier, client_id: application.clientId },
      ...{ redirect_uri: application.returnAddress, resource: RESOURCE, ...application.proof?.(), ...changes },
    });
  const refresh = (refreshToken: string, application = CLAUDE_CODE) =>
    token({
      ...{ grant_type: 'refresh_token', refresh_token: refreshToken, client_id: application.clientId },
      ...application.proof?.(),
    });

  /** From nothing to tokens. */
  const connect = async ({
    application = CLAUDE_CODE,
    host = 'shop.example',
    actor = owner,
    audience = 'admin',
    scopes,
  }: IConnectOptions = {}) => {
    const browser = openBrowser(host, actor, audience);
    const { requestId, verifier } = await browser.ask(application);
    const back = await browser.goBack(await browser.allow(requestId, scopes));
    const code = back.searchParams.get('code')!;
    return {
      ...(await exchange(code, verifier, application, { resource: RESOURCES[audience] })),
      code,
      verifier,
      back,
      requestId,
      browser,
    };
  };

  /** What an application does with its token. */
  const callTool = (
    accessToken: string | undefined,
    name = 'get_connection',
    {
      headers = {},
      input = {},
      audience = 'admin',
    }: { readonly headers?: Record<string, string>; readonly input?: object; readonly audience?: Audience } = {},
  ) =>
    http()
      .post(RESOURCES[audience].slice(SHOP.length))
      .set({ Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': '2025-06-18', ...headers })
      .set(accessToken === undefined ? {} : { Authorization: `Bearer ${accessToken}` })
      .send({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: input } });
  const statusWith = async (accessToken: string | undefined) => (await callTool(accessToken)).status;

  const readRows = <T extends object>(sql: string, replacements: Record<string, unknown> = {}) =>
    sequelize.query<T>(sql, { type: QueryTypes.SELECT, replacements });
  const turn = async (isWanted: boolean, name = 'admin') => {
    const { body } = await http().get('/api/v1/admin/connections').set(owner);
    const { switches } = body as { switches: { name: string; version: number }[] };
    const { version: expectedVersion } = switches.find((known) => known.name === name)!;
    const wanted = { name, isOn: isWanted, expectedVersion };
    return http().put('/api/v1/admin/connections/switch').set(owner).send(wanted);
  };
  if (isOn) await turn(true).then(({ status }) => status === 204 || Promise.reject(new Error(`Switch: ${status}`)));
  return {
    ...{ app, sequelize, http, web, storage, owner, ownerId, addUser, openBrowser, token, exchange, refresh, connect },
    ...{ callTool, statusWith, readRows, turn },
  };
};
export type ConnectionsTestbed = Awaited<ReturnType<typeof createConnectionsTestbed>>;
