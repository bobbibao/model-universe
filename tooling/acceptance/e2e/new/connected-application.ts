import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { type AddressInfo } from 'node:net';
import { type APIRequestContext, type APIResponse } from '@playwright/test';
import { z } from 'zod';
import { STORE_URL } from './targets.ts';

const CLIENT_ID = 'https://claude.ai/oauth/claude-code-client-metadata';
const tokenSchema = z.object({ access_token: z.string() });
const answerSchema = z.object({
  result: z.object({
    structuredContent: z.looseObject({}).optional(),
    content: z.array(z.object({ text: z.string() })).default([]),
  }),
});

/**
 * Claude Code as the shop sees it, for the admins or the customers of the shop: it waits on this machine for the answer
 * of the browser, and then uses the tools with its token.
 */
export const startApplication = async (path: '/api/mcp/admin' | '/api/mcp/account', scope: string) => {
  const answers: URL[] = [];
  const server = createServer((request, response) => {
    answers.push(new URL(request.url ?? '/', 'http://localhost'));
    response.end('Back in Claude Code');
  });
  await once(server.listen(0, 'localhost'), 'listening');
  const returnAddress = `http://localhost:${(server.address() as AddressInfo).port}/callback`;
  const verifier = randomBytes(32).toString('base64url');
  const resource = `${STORE_URL}${path}`;
  const signIn = new URLSearchParams({
    ...{ client_id: CLIENT_ID, redirect_uri: returnAddress, response_type: 'code', resource, scope },
    ...{ state: 'of-claude-code', code_challenge_method: 'S256' },
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
  });
  let token = '';

  /** Once the browser came back. */
  const finish = async (request: APIRequestContext): Promise<void> => {
    const code = answers.at(-1)?.searchParams.get('code') ?? '';
    const form = { grant_type: 'authorization_code', code, code_verifier: verifier, client_id: CLIENT_ID };
    const answer = await request.post('/api/oauth/token', { form: { ...form, redirect_uri: returnAddress } });
    token = tokenSchema.parse(await answer.json()).access_token;
    server.close();
  };
  const useTool = (request: APIRequestContext, name: string, input: object = {}): Promise<APIResponse> =>
    request.post(path, {
      headers: {
        ...{ accept: 'application/json, text/event-stream', authorization: `Bearer ${token}` },
        'mcp-protocol-version': '2025-06-18',
      },
      data: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: input } },
    });
  const answerOf = async (request: APIRequestContext, name: string, input: object = {}): Promise<unknown> => {
    const answer = await useTool(request, name, input);
    // An event stream with one message.
    const [, message = ''] = /^data: (.*)$/m.exec(await answer.text()) ?? [];
    const { structuredContent, content } = answerSchema.parse(JSON.parse(message)).result;
    return structuredContent ?? JSON.parse(content[0]?.text ?? 'null');
  };
  return {
    ...{ signInAddress: `/api/oauth/authorize?${signIn.toString()}`, host: new URL(returnAddress).host, resource },
    ...{ finish, useTool, answerOf },
  };
};
export type ConnectedApplication = Awaited<ReturnType<typeof startApplication>>;
