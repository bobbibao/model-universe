import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { readShopRoutes } from '../src/inventory/shop-routes.ts';
import { RECORDINGS_DIR } from '../src/recording/options.ts';
import { type IStep } from '../src/recording/step.interface.ts';
import { SCENARIOS } from '../src/scenarios/index.ts';

const recordingOf = (name: string) =>
  JSON.parse(readFileSync(path.join(RECORDINGS_DIR, `${name}.json`), 'utf8')) as IStep[];
const recordings = SCENARIOS.map(({ name }) => ({ name, steps: recordingOf(name) }));

/** What today's shop must answer whatever the recordings say, so recording a mistake cannot turn it into the rule. */
describe('recorded answers', () => {
  const access = recordingOf('12-access');
  const answersTo = (visitor: string, statuses: readonly number[]) =>
    access
      .filter(({ request, status }) => request.startsWith(`${visitor} `) && !statuses.includes(status))
      .map(({ request }) => request);

  it('turn a guest away from every protected route', () => {
    expect(answersTo('guest', [401])).toEqual([]);
  });

  it('turn customers and staff away from every route above them', () => {
    expect(answersTo('customer', [403])).toEqual([]);
    expect(answersTo('staff', [403])).toEqual([]);
  });

  // Reads the code of the whole shop, which takes a while beside other checks.
  it('cover every route that is not open to everyone', { timeout: 180_000 }, () => {
    const protectedRoutes = readShopRoutes({ hasCoverage: false }).filter((route) => !route.access.includes('guest'));
    const agentRoutes = protectedRoutes.filter((route) => route.access.includes('agent'));
    expect(access.filter(({ request }) => request.startsWith('guest '))).toHaveLength(
      protectedRoutes.length + agentRoutes.length,
    );
  });

  it.each(['02-checkout-deposit', '06-returns', '07-holds', '08-buyback', '09-pawn'])(
    'keep the records of one customer from another in %s',
    (name) => {
      const attempts = recordingOf(name).filter(({ request }) => /^stranger .*<id>/.test(request));
      expect(attempts.length).toBeGreaterThan(0);
      expect(attempts.filter(({ status }) => status !== 403 && status !== 404)).toEqual([]);
    },
  );

  it.each(recordings)('$name has no server error', ({ steps }) => {
    expect(steps.filter(({ status }) => status >= 500).map(({ request }) => request)).toEqual([]);
  });

  it.each(recordings)('$name holds no key, token or password hash', ({ steps }) => {
    expect(JSON.stringify(steps)).not.toMatch(/\$2[aby]\$|eyJ[\w-]{10}|-----BEGIN|checksum/i);
  });
});
