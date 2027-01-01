import { expect, it } from 'vitest';
import {
  findApplication,
  isKeysAddress,
  mayReturnTo,
  provesItselfAsKnown,
} from '#modules/operations/connections/domain/known-application.policy.js';

const CLAUDE_CODE = findApplication('https://claude.ai/oauth/claude-code-client-metadata')!;
const CLAUDE = findApplication('https://claude.ai/oauth/mcp-oauth-client-metadata')!;
const CHATGPT = findApplication('https://chatgpt.com/oauth/client.json')!;

it('knows an application by the exact address of its document', () => {
  expect([CLAUDE.name, CLAUDE_CODE.name, CHATGPT.name]).toEqual(['Claude', 'Claude Code', 'ChatGPT']);
  for (const other of [
    'https://claude.ai/oauth/claude-code-client-metadata/',
    'https://claude.ai/oauth/claude-code-client-metadata?a=1',
    'http://claude.ai/oauth/claude-code-client-metadata',
    'https://CLAUDE.ai/oauth/claude-code-client-metadata',
    '',
    undefined,
  ])
    expect(findApplication(other)).toBeUndefined();
});

it.each([
  [CLAUDE_CODE, 'http://localhost:3118/callback', true],
  [CLAUDE_CODE, 'http://127.0.0.1:50000/callback', true],
  [CLAUDE_CODE, 'http://[::1]:50000/callback', true],
  [CLAUDE_CODE, 'http://localhost.evil.example/callback', false],
  [CLAUDE_CODE, 'https://claude.ai/callback', false],
  // Only for Claude Code: on the web an address of the own computer is a trap.
  [CLAUDE, 'http://localhost:3118/callback', false],
  [CHATGPT, 'http://127.0.0.1/callback', false],
  [CLAUDE, 'https://claude.ai/api/mcp/auth_callback', true],
  [CLAUDE, 'http://claude.ai/api/mcp/auth_callback', false],
  [CLAUDE, 'https://claude.ai.evil.example/', false],
  [CLAUDE, 'https://chatgpt.com/', false],
  [CHATGPT, 'https://chatgpt.com/connector_platform_oauth_redirect', true],
  [CLAUDE, 'not an address', false],
])('%o returns to %s: %s', (application, address, isAllowed) => {
  expect(mayReturnTo(application, address)).toBe(isAllowed);
});

it('takes ChatGPT only with its own keys, and the others only without any', () => {
  const keysAddress = 'https://chatgpt.com/oauth/jwks.json';
  expect(provesItselfAsKnown(CHATGPT, { method: 'private_key_jwt', keysAddress })).toBe(true);
  // Not even its own document lets it do without.
  expect(provesItselfAsKnown(CHATGPT, { method: 'none', keysAddress })).toBe(false);
  for (const other of ['https://chatgpt.com/oauth/jwks.json?a=1', 'https://evil.example/jwks.json', undefined])
    expect(provesItselfAsKnown(CHATGPT, { method: 'private_key_jwt', keysAddress: other })).toBe(false);
  expect(provesItselfAsKnown(CLAUDE, { method: 'none', keysAddress: undefined })).toBe(true);
  expect(provesItselfAsKnown(CLAUDE, { method: 'private_key_jwt', keysAddress })).toBe(false);
  expect([isKeysAddress(keysAddress), isKeysAddress('https://chatgpt.com/oauth/client.json')]).toEqual([true, false]);
});
