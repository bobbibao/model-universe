import { createServer, type IncomingMessage, type Server } from 'node:http';
import { json } from 'node:stream/consumers';
import { z } from 'zod';
import { answerCarrier } from './fake-carrier.ts';
import { FakeFileStore } from './fake-file-store.ts';
import { type FakePayos } from './fake-payos.ts';
import { type Mailbox } from './mailbox.ts';

/** What Claude Code says of itself at `https://claude.ai/oauth/claude-code-client-metadata`. */
const CLAUDE_CODE = {
  client_id: 'https://claude.ai/oauth/claude-code-client-metadata',
  client_name: 'Claude Code',
  redirect_uris: ['http://localhost/callback', 'http://127.0.0.1/callback'],
  grant_types: ['authorization_code', 'refresh_token'],
  response_types: ['code'],
  application_type: 'native',
  token_endpoint_auth_method: 'none',
};

const paymentSchema = z.object({ memo: z.string(), amountVnd: z.int().positive().optional() });

/**
 * One local server in the place of every outside service of the shop. Tests use two paths of its own: `/pay` gives the
 * signed webhook of a customer's transfer, `/mail?to=` the mail the shop sent to an address.
 */
export const createOutsideWorld = (payos: FakePayos, mailbox: Mailbox): Server => {
  const answer = async (request: IncomingMessage, url: URL): Promise<object | undefined> => {
    const body: unknown = request.method === 'POST' ? await json(request).catch(() => undefined) : undefined;
    if (url.pathname === '/pay') {
      const { memo, amountVnd } = paymentSchema.parse(body);
      return payos.pay(memo, amountVnd);
    }
    if (url.pathname === new URL(CLAUDE_CODE.client_id).pathname) return CLAUDE_CODE;
    if (url.pathname === '/mail') return mailbox.mails.filter(({ to }) => to === url.searchParams.get('to'));
    return payos.answer(request.method ?? 'GET', url.pathname, body) ?? answerCarrier(url);
  };
  const files = new FakeFileStore();
  return createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    if (url.pathname.startsWith('/files/')) {
      // A browser sends the photos of a customer to the store itself.
      response.setHeader('Access-Control-Allow-Origin', '*');
      if (request.method === 'OPTIONS') {
        response
          .writeHead(204, { 'Access-Control-Allow-Methods': 'GET, PUT', 'Access-Control-Allow-Headers': '*' })
          .end();
        return;
      }
      void files.answer(request, response, url.pathname);
      return;
    }
    answer(request, url)
      .then((data) =>
        response.writeHead(data ? 200 : 404, { 'Content-Type': 'application/json' }).end(JSON.stringify(data ?? {})),
      )
      .catch((error: unknown) => response.writeHead(400).end(String(error)));
  });
};
