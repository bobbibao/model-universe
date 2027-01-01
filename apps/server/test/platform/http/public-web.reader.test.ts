import { EventEmitter } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import https from 'node:https';
import { PassThrough } from 'node:stream';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PublicWebReader } from '#platform/http/public-web.reader.js';

const LIMITS = { maxBytes: 10, timeoutMs: 500, accept: 'application/json' };
const reader = new PublicWebReader();
afterEach(() => vi.restoreAllMocks());

describe('an address that is not of the public web', () => {
  it.each([
    'http://example.com/',
    'ftp://example.com/',
    'file:///etc/passwd',
    'https://me:secret@example.com/',
    '/here',
  ])('refuses %s before it asks anybody', async (address) => {
    await expect(reader.read(address, LIMITS)).rejects.toThrow(TypeError);
  });

  it.each([
    'https://127.0.0.1/',
    'https://[::1]/',
    'https://10.0.0.8/',
    'https://192.168.1.1/',
    'https://169.254.169.254/latest/meta-data',
    'https://[::ffff:127.0.0.1]/',
    'https://0.0.0.0/',
    // A name counts as what it leads to.
    'https://localhost/',
  ])('does not connect to %s', async (address) => {
    const inside = createServer().listen(0, '127.0.0.1');
    await new Promise((resolve) => inside.once('listening', resolve));
    const connected = vi.fn();
    inside.on('connection', connected);
    const url = new URL(address);
    url.port = String((inside.address() as AddressInfo).port);
    await expect(reader.read(url.href, LIMITS)).rejects.toThrow(/is not allowed/);
    expect(connected).not.toHaveBeenCalled();
    inside.close();
  });
});

describe('an answer', () => {
  const answerWith = (status: number, headers: Record<string, string>, ...parts: string[]) => {
    vi.spyOn(https, 'request').mockImplementation(((
      _url: URL,
      _options: object,
      onAnswer: (answer: object) => void,
    ) => {
      const answer = Object.assign(new PassThrough(), { statusCode: status, headers });
      setImmediate(() => {
        onAnswer(answer);
        for (const part of parts) if (!answer.destroyed) answer.write(part);
        if (!answer.destroyed) answer.end();
      });
      return Object.assign(new EventEmitter(), { end: vi.fn() });
    }) as never);
  };

  it('comes with its status, its headers and its content', async () => {
    answerWith(200, { 'cache-control': 'max-age=60' }, '{"a"', ':1}');
    const { status, headers, content } = await reader.read('https://example.com/', LIMITS);
    expect([status, headers['cache-control'], content.toString()]).toEqual([200, 'max-age=60', '{"a":1}']);
  });

  it('ends at the limit, whatever its header says about the size', async () => {
    answerWith(200, { 'content-length': '5' }, '123456', '789012');
    await expect(reader.read('https://example.com/', LIMITS)).rejects.toThrow('More than 10 bytes.');
  });

  it('leads nowhere else', async () => {
    answerWith(302, { location: 'https://10.0.0.1/' });
    expect((await reader.read('https://example.com/', LIMITS)).status).toBe(302);
    expect(https.request).toHaveBeenCalledOnce();
  });

  it('follows as many redirects as it may, and none into our network', async () => {
    answerWith(302, { location: '/again' });
    const limits = { ...LIMITS, maxRedirects: 3 };
    expect((await reader.read('https://example.com/', limits)).status).toBe(302);
    expect(vi.mocked(https.request).mock.calls.map(([url]) => String(url))).toEqual([
      ...['https://example.com/', ...Array.from({ length: 3 }, () => 'https://example.com/again')],
    ]);
    vi.restoreAllMocks();
    answerWith(302, { location: 'http://example.com/' });
    await expect(reader.read('https://example.com/', limits)).rejects.toThrow(TypeError);
  });
});
