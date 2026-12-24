import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { reportPageError, watchPageErrors } from '../src/index.js';

const listeners = new Map<string, (event: object) => void>();
const fetched = vi.fn<(url: string, init: { readonly body: string }) => Promise<unknown>>();
const reports = (): unknown[] => fetched.mock.calls.map(([, { body }]) => JSON.parse(body) as unknown);

beforeEach(() => {
  fetched.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal('fetch', fetched);
  vi.stubGlobal('location', { pathname: '/vi/cart' });
  vi.stubGlobal('addEventListener', (kind: string, listener: (event: object) => void) => listeners.set(kind, listener));
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const errorOf = (message: string, script: string, name = 'TypeError'): Error =>
  Object.assign(new Error(message), {
    name,
    stack: `${name}: ${message}\n at run (https://shop.test${script}a.js:1:2)`,
  });

it('reports one failure once, with the page and what the visitor can quote', () => {
  const ref = reportPageError({ message: 'It broke', code: 'PAGE_CRASH' });
  expect(ref).toMatch(/^[A-Z2-9]{6}$/);
  expect(reportPageError({ message: 'It broke', code: 'PAGE_CRASH' })).toBe(ref);
  expect(reports()).toEqual([{ message: 'It broke', page: '/vi/cart', code: 'PAGE_CRASH', ref }]);
});

it('stays quiet when the report itself fails', () => {
  fetched.mockRejectedValue(new Error('offline'));
  expect(() => {
    reportPageError({ message: 'Nobody hears this' });
  }).not.toThrow();
});

it('reports what the scripts of the site did not catch, and nothing else', () => {
  watchPageErrors({ scripts: '/_next/' });
  const crash = (error: Error): void =>
    listeners.get('error')?.({ message: error.message, filename: '', lineno: 1, colno: 2, error });
  const reject = (reason: unknown): void => listeners.get('unhandledrejection')?.({ reason });
  crash(errorOf('of an extension', '/extension/'));
  crash(errorOf('of the site', '/_next/'));
  reject(errorOf('Out of stock', '/_next/', 'ApiProblem'));
  reject(errorOf('Failed to fetch', '/_next/'));
  reject('text');
  reject(errorOf('of a promise', '/_next/'));
  expect(reports()).toEqual([
    expect.objectContaining({ message: 'of the site', code: 'PAGE_ERROR' }),
    expect.objectContaining({ message: 'of a promise', code: 'UNHANDLED_REJECTION' }),
  ]);
});
